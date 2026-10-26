# API and shared DTO contracts

Status: approved contracts; shared TypeScript definitions established in Phase 2 and endpoints implemented in Phase 3. Final behavioral verification remains pending. Paths are same-origin JSON endpoints; dates are UTC ISO 8601 strings, IDs are UUID strings, money is integer USD cents. Use `src/contracts/catalog.ts`, `cart.ts`, `checkout.ts`, `errors.ts` and `limits.ts` as orchestrator-owned shared definitions. Backend owns runtime request validation and never accepts an unchecked DTO cast as validation.

## Common conventions and limits

- JSON success responses use the shapes below directly. Errors use `{ error: { code, message, fieldErrors?, details? } }`. `fieldErrors` maps field paths (for example `customer.email` or `items.0.quantity`) to string arrays. `details` is the documented code-specific shape; no stack traces or ORM messages.
- Reject unknown JSON fields and query keys, repeated scalar query keys, malformed numbers/UUIDs, non-JSON mutation bodies and bodies larger than 16 KiB. Trim textual inputs, but preserve address/name capitalization. Input validation errors are HTTP 400 `VALIDATION_ERROR`; unsupported content type 415 `UNSUPPORTED_MEDIA_TYPE`; oversized body 413 `PAYLOAD_TOO_LARGE`.
- At most 50 distinct cart lines; quantity is an integer from 1 through 99. Duplicate product IDs in API input are invalid. Empty quote input is allowed; empty checkout is invalid. Client cart normalization may coalesce duplicates before request submission.
- Product unit prices range from 1 through 100,000 cents. The maximum theoretical subtotal is 495,000,000 cents (`50 × 99 × 100,000`), within PostgreSQL signed 32-bit integer bounds. All calculations assert safe integers; fees are zero.
- POST endpoints require `Origin` to equal configured `APP_ORIGIN`; missing/mismatched origin returns 403 `FORBIDDEN`. They have no permissive CORS policy. Client mutations send same-origin credentials. Quote, session and order endpoints use `Cache-Control: private, no-store`; catalog endpoints use `no-store` for this demo.
- Internal unexpected errors return 500 `INTERNAL_ERROR`; transient database unavailability or exhausted transaction retries return 503 `SERVICE_UNAVAILABLE`. These do not confirm that an order failed: retry a checkout with the same key/body. Never leak exception text.

## Shared catalog DTOs

```ts
type Currency = "USD";
type CategoryDto = { id: string; slug: string; name: string };
type ProductSummaryDto = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string; // Local /products/... asset path
  imageAlt: string;
  category: CategoryDto;
  unitPriceMinor: number;
  currency: Currency;
  stockQuantity: number;
  inStock: boolean; // stockQuantity > 0
};
type ProductDetailDto = ProductSummaryDto & {
  sku: string;
  description: string; // Plain text, never HTML
};
```

### `GET /api/categories`

200: `{ items: CategoryDto[] }`, sorted by name then ID. Include categories with at least one active product, including out-of-stock products. No query parameters.

### `GET /api/products`

| Parameter | Default | Valid values / meaning |
| --- | --- | --- |
| `q` | empty | Trimmed string, at most 100 characters; case-insensitive literal substring of name or description |
| `category` | absent | One category slug, lowercase letters/digits with internal hyphens, at most 80 characters |
| `minPrice` | absent | Integer cents, 0–100,000, inclusive |
| `maxPrice` | absent | Integer cents, 0–100,000, inclusive; must be ≥ minPrice when both supplied |
| `inStock` | `false` | Exactly `true` or `false`; true requires stockQuantity > 0 |
| `sort` | `name-asc` | `name-asc`, `price-asc`, `price-desc` |
| `page` | `1` | Integer 1–10,000 |
| `pageSize` | `24` | Integer 1–48 |

All filters combine with AND; the name/description search combines with OR internally. Treat `%` and `_` as literal search characters, not user-defined SQL wildcards. Query strings use full integer tokens, so `1.5`, `1e2` and `12abc` are invalid. Only active products are listed. Unknown category slug yields an empty result rather than an input error. Sort ties by product ID ascending; name sorting uses the database's configured collation. Offset pagination is adequate for the small seed catalog; concurrent stock changes may alter pages between requests.

200: `{ items: ProductSummaryDto[], pagination: { page, pageSize, totalItems, totalPages } }`. All pagination fields are integers; `totalPages` is zero for no matches. A page beyond the last returns an empty list and unchanged requested page metadata. Fetch count and page from the same read snapshot where practical. Invalid parameters: 400 `VALIDATION_ERROR` with field errors. The page URL uses exactly these query names; resetting a filter also resets page to 1.

### `GET /api/products/[slug]`

Slug syntax matches category slug except maximum length is 120. 200: `{ product: ProductDetailDto }`. Unknown, malformed or inactive product: 404 `PRODUCT_NOT_FOUND`.

## Session and quote

Browser recovery safeguard: the session endpoint includes a `Checkout-Session`
response header (64 lowercase hex characters). It is a domain-separated public
comparison marker, not the bearer cookie or ownership hash. New browser attempts
store it alongside key/body and send it on every order POST. A missing response
marker blocks fresh browser submission. A supplied order marker is validated
against the current cookie before any lookup/write; mismatch returns 401
`SESSION_REQUIRED`. Explicit non-UI API callers may omit this header and retain
guest-scoped idempotency semantics. Legacy stored browser attempts without the
marker remain locked without automatic POST, pending explicit abandonment.

### `POST /api/session`

Body: `{}`. 204 with no response body. Establish/retain the HttpOnly guest cookie described in `architecture.md`; no database row or client-visible token is created. Frontend calls and awaits this route before a fresh checkout submission, only after checking that no unresolved attempt exists in sessionStorage. Recovery of an unresolved attempt calls `POST /api/orders` directly without bootstrap and stops on `SESSION_REQUIRED`. Existing valid cookie is unchanged. This endpoint alone cannot recover ownership after a cookie is lost.

### `POST /api/cart/quote`

Body: `{ items: Array<{ productId: string, quantity: number }> }`. No guest cookie required. 200:

```ts
type QuoteLineDto = {
  productId: string;
  quantity: number;
  product: ProductSummaryDto | null; // null for missing/inactive product
  lineTotalMinor: number | null; // current unit price × requested quantity, or null
  issue: "PRODUCT_UNAVAILABLE" | "INSUFFICIENT_STOCK" | null;
};
type CartQuoteDto = {
  items: QuoteLineDto[]; // Request order
  currency: "USD";
  subtotalMinor: number | null;
  shippingMinor: 0;
  taxMinor: 0;
  totalMinor: number | null;
  canCheckout: boolean;
};
```

Response body is `{ quote: CartQuoteDto }`. Unavailable product data is not disclosed. Insufficient-stock lines retain current product/price and show available quantity; missing/inactive lines have null product and line total. Totals are null whenever any issue exists, otherwise sum all line totals. An empty quote has zero totals and `canCheckout: false`; a nonempty issue-free quote has `canCheckout: true`. These are business states in a successful quote, not HTTP errors. Quote values are neither a reservation nor a signed authorization to purchase.

## Checkout

### `POST /api/orders`

Required header: `Idempotency-Key: <UUID v4>`. Required valid guest cookie; absent/malformed cookie yields 401 `SESSION_REQUIRED` and does not bootstrap implicitly. Body:

```ts
type CheckoutRequest = {
  items: Array<{
    productId: string;
    quantity: number;
    expectedUnitPriceMinor: number;
  }>;
  customer: { name: string; email: string };
  shippingAddress: {
    line1: string;
    line2?: string;
    city: string;
    postalCode: string;
    countryCode: "US";
  };
};
```

Demo shipping is US-only; show this fixed country in the form. Validation: name 1–120 characters; email trimmed, at most 254 characters and valid email syntax; line1 1–200; line2 0–200; city 1–100; US postalCode exactly five digits or five digits, hyphen and four digits. `expectedUnitPriceMinor` follows product price bounds. Reject control characters in name/address values. Client validation improves feedback, but server validation is authoritative. No client totals, currency, tax, shipping charge, order status, customer ID or payment fields are accepted.

Canonicalization for idempotency: normalize UUIDs to lowercase; trim text; lowercase email; normalize omitted/empty line2 to an empty string; sort items by productId; serialize these known fields in a fixed order including expected prices and normalized contact/address. SHA-256 of that serialization is the request hash. Array reordering and inconsequential surrounding whitespace replay successfully. A change of quantity, expected price, contact or address with the same key conflicts. Scope the key to the guest cookie hash, not globally.

Initial success: 201 `{ order: OrderConfirmationDto }`, `Location: /api/orders/<orderId>`. Matching replay: 200 with the same order DTO and `Idempotency-Replayed: true`. Orders always reflect the original snapshot, even if products or stock have since changed. Frontend navigates to `/orders/<orderId>`; the URL contains no credentials.

| Status / code | Meaning / structured details |
| --- | --- |
| 400 `VALIDATION_ERROR` | Invalid header/body, duplicate IDs or invalid limits; fieldErrors identify fields |
| 401 `SESSION_REQUIRED` | No usable guest cookie or supplied marker mismatches; stop recovery |
| 409 `IDEMPOTENCY_CONFLICT` | Guest/key already belongs to a different normalized request; no order contents in error |
| 409 `PRODUCT_UNAVAILABLE` | Missing/inactive product; `{ productIds: string[] }` |
| 409 `PRICE_CHANGED` | Quote stale; `{ items: [{ productId, expectedUnitPriceMinor, currentUnitPriceMinor }] }` |
| 409 `INSUFFICIENT_STOCK` | Requested quantity unavailable; `{ items: [{ productId, requestedQuantity, availableQuantity }] }` |

When multiple business conflicts exist, return one code with all affected lines for that code in this order: unavailable, price changed, insufficient stock. Requote before the customer corrects/resubmits. These conflict responses guarantee no new order or stock mutation from that attempt. Successful idempotent replay is checked before those business validations. Origin/content-type/body-size and generic infrastructure errors follow common conventions.

The client retries an uncertain submission using its exact frozen key/body; it must not generate a new key merely because of a timeout. After an explicit conflict and user correction it uses a new key. If the cookie was lost, do not silently bootstrap and retry a potentially committed order under a new owner. See `architecture.md` for browser attempt storage and cart clearing semantics.

## Order confirmation

```ts
type OrderConfirmationDto = {
  id: string;
  status: "SIMULATED_CONFIRMED";
  createdAt: string;
  currency: "USD";
  items: Array<{
    productId: string;
    productName: string;
    sku: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
  }>;
  subtotalMinor: number;
  shippingMinor: 0;
  taxMinor: 0;
  totalMinor: number;
};
```

Items are sorted by productId for deterministic replay. Contact data, full shipping address, guest hash, request hash and idempotency key are deliberately absent from confirmation DTOs and API logs. Confirmation shows products, quantity, total, date, order reference and the simulated status; it does not imply a real payment or shipment.

### `GET /api/orders/[orderId]`

200: `{ order: OrderConfirmationDto }`, only if the guest cookie owns that order. Malformed/unknown ID or absent/foreign/malformed cookie: 404 `ORDER_NOT_FOUND`, identical public error shape. No list, edit, delete or payment endpoint. The server-rendered `/orders/[orderId]` page uses the same authorization service and not-found behavior.

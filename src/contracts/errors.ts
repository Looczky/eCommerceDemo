export type FieldErrors = Record<string, string[]>;

export type ErrorDetailsByCode = {
  VALIDATION_ERROR: undefined;
  FORBIDDEN: undefined;
  UNSUPPORTED_MEDIA_TYPE: undefined;
  PAYLOAD_TOO_LARGE: undefined;
  INTERNAL_ERROR: undefined;
  SERVICE_UNAVAILABLE: undefined;
  PRODUCT_NOT_FOUND: undefined;
  ORDER_NOT_FOUND: undefined;
  SESSION_REQUIRED: undefined;
  IDEMPOTENCY_CONFLICT: undefined;
  PRODUCT_UNAVAILABLE: { productIds: string[] };
  PRICE_CHANGED: { items: Array<{ productId: string; expectedUnitPriceMinor: number; currentUnitPriceMinor: number }> };
  INSUFFICIENT_STOCK: { items: Array<{ productId: string; requestedQuantity: number; availableQuantity: number }> };
};
export type ApiErrorCode = keyof ErrorDetailsByCode;
/** Discriminated union preserves the relationship between code and details. */
export type ApiErrorResponse<C extends ApiErrorCode = ApiErrorCode> = {
  [K in C]: {
    error: { code: K; message: string; fieldErrors?: FieldErrors } &
      (ErrorDetailsByCode[K] extends undefined ? { details?: never } : { details: ErrorDetailsByCode[K] });
  };
}[C];

export const ERROR_HTTP_STATUS = {
  VALIDATION_ERROR: 400,
  FORBIDDEN: 403,
  UNSUPPORTED_MEDIA_TYPE: 415,
  PAYLOAD_TOO_LARGE: 413,
  INTERNAL_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
  PRODUCT_NOT_FOUND: 404,
  ORDER_NOT_FOUND: 404,
  SESSION_REQUIRED: 401,
  IDEMPOTENCY_CONFLICT: 409,
  PRODUCT_UNAVAILABLE: 409,
  PRICE_CHANGED: 409,
  INSUFFICIENT_STOCK: 409,
} as const satisfies Record<ApiErrorCode, number>;

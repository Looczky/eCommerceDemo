import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { ERROR_HTTP_STATUS, type ApiErrorCode, type ErrorDetailsByCode, type FieldErrors } from "@/contracts/errors";

type ErrorOptions = { fieldErrors?: FieldErrors; details?: ErrorDetailsByCode[ApiErrorCode] };

export class ApiError extends Error {
  readonly status: number;
  readonly fieldErrors?: FieldErrors;
  readonly details?: ErrorDetailsByCode[ApiErrorCode];

  constructor(readonly code: ApiErrorCode, message: string, options: ErrorOptions = {}) {
    super(message);
    this.name = "ApiError";
    this.status = ERROR_HTTP_STATUS[code];
    this.fieldErrors = options.fieldErrors;
    this.details = options.details;
  }
}

export function invalid(field: string, message: string): never {
  throw new ApiError("VALIDATION_ERROR", "Check the submitted values.", { fieldErrors: { [field]: [message] } });
}

export function isTransientDatabaseError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientInitializationError) return true;
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (["P1000", "P1001", "P1002", "P1008", "P1017", "P2024", "P2028", "P2034"].includes(error.code)) return true;
  const metadata = error.meta as { code?: string; driverAdapterError?: { cause?: { originalCode?: string } } } | undefined;
  const sqlState = metadata?.code ?? metadata?.driverAdapterError?.cause?.originalCode;
  return ["P2010", "P2039"].includes(error.code) && ["40001", "40P01", "53300", "57P01", "08006"].includes(String(sqlState));
}

export function publicError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (isTransientDatabaseError(error)) return new ApiError("SERVICE_UNAVAILABLE", "Service temporarily unavailable. Please retry safely.");
  return new ApiError("INTERNAL_ERROR", "An unexpected error occurred. Please try again.");
}

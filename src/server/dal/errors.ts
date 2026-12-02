export type DalErrorCode =
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "CONFLICT"
  | "INTERNAL_ERROR";

export type DalErrorPayload = {
  code: DalErrorCode;
  message: string;
  status: number;
};

export type DalResult<T> = { ok: true; data: T } | { ok: false; error: DalErrorPayload };

const ERROR_STATUS_MAP: Record<DalErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  CONFLICT: 409,
  INTERNAL_ERROR: 500,
};

export function dalOk<T>(data: T): DalResult<T> {
  return { ok: true, data };
}

export function dalErr<T = never>(code: DalErrorCode, message: string): DalResult<T> {
  return {
    ok: false,
    error: {
      code,
      message,
      status: ERROR_STATUS_MAP[code],
    },
  };
}

import { NextResponse } from "next/server";
import { ZodError } from "zod";

// An error that carries its own HTTP status (401 / 403 / 404 / 409…).
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

// Server-only. Converts thrown errors into consistent JSON responses that the
// axios interceptor can read as `{ message }`.
export function errorResponse(e: unknown) {
  if (e instanceof ZodError) {
    return NextResponse.json(
      { message: e.issues[0]?.message ?? "Invalid input", issues: e.issues },
      { status: 422 },
    );
  }
  if (e instanceof HttpError) {
    return NextResponse.json({ message: e.message }, { status: e.status });
  }
  const message = e instanceof Error ? e.message : "Something went wrong";
  return NextResponse.json({ message }, { status: 400 });
}

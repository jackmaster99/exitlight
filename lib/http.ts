import { NextResponse } from "next/server";
import { CgError } from "./cg";

export function fail(e: unknown) {
  if (e instanceof CgError) {
    const status = e.status === 404 ? 404 : e.status === 429 ? 429 : e.status === 504 ? 504 : 502;
    const error = e.status === 404 ? "not_found" : e.status === 429 ? "rate_limited" : e.status === 504 ? "unavailable" : "upstream";
    return NextResponse.json({ error, message: e.message }, { status });
  }
  return NextResponse.json({ error: "internal", message: (e as Error)?.message ?? "error" }, { status: 500 });
}

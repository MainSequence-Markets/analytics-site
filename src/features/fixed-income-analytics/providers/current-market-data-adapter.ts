import { apiPost } from "@/lib/api/client";
import {
  coreApiGet,
  coreApiPost,
  pricingApiPost,
} from "@/lib/runtime/markets-runtime";

const CURRENT_MARKET_DATA_PROVIDER = "valmer";

type QueryParameters = Record<string, string | number | boolean | null | undefined>;

export function fixedIncomeCoreGet<T>(
  path: string,
  params: QueryParameters = {},
  signal?: AbortSignal,
): Promise<T> {
  return coreApiGet<T>(
    path,
    { ...params, provider: CURRENT_MARKET_DATA_PROVIDER },
    signal,
  );
}

export function fixedIncomeCorePost<T>(
  path: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  return coreApiPost<T>(path, withCurrentProvider(body), signal);
}

export function fixedIncomePricingPost<T>(
  path: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  return pricingApiPost<T>(path, withCurrentProvider(body), signal);
}

export function fixedIncomePost<T>(
  path: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<T> {
  return apiPost<T>(path, withCurrentProvider(body), signal);
}

function withCurrentProvider(body: Record<string, unknown>): Record<string, unknown> {
  return { ...body, provider: CURRENT_MARKET_DATA_PROVIDER };
}

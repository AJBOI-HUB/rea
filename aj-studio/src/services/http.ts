import axios, {type AxiosRequestConfig} from 'axios';
import type {MusicSource} from '../types/music';

export const http = axios.create({
  timeout: 15_000,
  headers: {Accept: 'application/json'},
});

export class ProviderError extends Error {
  constructor(
    public readonly source: MusicSource,
    message: string,
    public readonly retryable = true,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}

export async function requestJson<T>(
  source: MusicSource,
  config: AxiosRequestConfig,
): Promise<T> {
  try {
    const response = await http.request<T>(config);
    if (response.status >= 400) {
      throw new ProviderError(source, `HTTP ${response.status}`, response.status >= 500);
    }
    return response.data;
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    const axiosError = error as {
      message?: string;
      response?: {status?: number; data?: {error?: {message?: string}}};
      code?: string;
    };
    const status = axiosError.response?.status;
    const apiMessage = axiosError.response?.data?.error?.message;
    const message =
      apiMessage ??
      (status === 403
        ? 'Access denied — check the API key and its restrictions'
        : status === 429
          ? 'Rate limit reached — try again shortly'
          : status
            ? `HTTP ${status}`
            : axiosError.code === 'ECONNABORTED'
              ? 'Request timed out'
              : axiosError.message ?? 'Network request failed');
    throw new ProviderError(source, message, !status || status >= 500 || status === 429, status);
  }
}

export function withTimeout(signal?: AbortSignal): AbortSignal | undefined {
  return signal;
}

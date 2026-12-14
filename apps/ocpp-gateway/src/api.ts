/** Cliente de los endpoints internos de la API (/internal/ocpp/*). */
export class ApiClient {
  constructor(
    private readonly baseUrl: string,
    private readonly internalKey: string,
  ) {}

  async post<T = Record<string, unknown>>(path: string, body: Record<string, unknown>): Promise<T> {
    const res = await fetch(`${this.baseUrl}/internal/ocpp/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Internal-Key': this.internalKey },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`API ${path} respondió ${res.status}: ${text.slice(0, 200)}`);
    }
    return (await res.json()) as T;
  }
}

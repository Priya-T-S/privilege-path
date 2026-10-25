import type { AnalyzeResponse, GraphResponse, HealthResponse } from '../types/iam'

async function request<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })

  if (!response.ok) {
    const detail = await response.text()
    throw new Error(detail || `Request failed with status ${response.status}`)
  }

  return response.json() as Promise<T>
}

export function getHealth(): Promise<HealthResponse> {
  return request<HealthResponse>('/health')
}

export function analyzePolicy(policy: Record<string, unknown>): Promise<AnalyzeResponse> {
  return request<AnalyzeResponse>('/api/v1/analyze', {
    method: 'POST',
    body: JSON.stringify({ policy }),
  })
}

export function buildIamGraph(payload: Record<string, unknown>): Promise<GraphResponse> {
  return request<GraphResponse>('/api/v1/iam/graph', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

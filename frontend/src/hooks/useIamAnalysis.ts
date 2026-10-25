import { useMutation, useQuery } from '@tanstack/react-query'
import { analyzePolicy, buildIamGraph, getHealth } from '../services/api'
import { DEFAULT_GRAPH_REQUEST, DEFAULT_POLICY } from '../types/iam'

export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
    retry: 0,
    staleTime: 30_000,
  })
}

export function useDefaultAnalysis() {
  return useQuery({
    queryKey: ['analysis', 'default-policy'],
    queryFn: () => analyzePolicy(DEFAULT_POLICY),
    retry: 0,
    staleTime: 60_000,
  })
}

export function useAnalyzePolicy() {
  return useMutation({
    mutationFn: analyzePolicy,
  })
}

export function usePolicyGraph() {
  return useQuery({
    queryKey: ['graph', 'default-import'],
    queryFn: () => buildIamGraph(DEFAULT_GRAPH_REQUEST),
    retry: 0,
    staleTime: 60_000,
  })
}

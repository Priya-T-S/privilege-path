import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { useWorkspace } from '../lib/auth'
import type { ScanImportRequest } from '../types/api'

// Every key is rooted at ['workspace', id] so switching workspaces or creating a scan
// invalidates exactly the data that belongs to that workspace.

export function useSummary() {
  const { workspaceId } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', workspaceId, 'summary'],
    queryFn: ({ signal }) => api.summary(workspaceId, signal),
  })
}

export function useScans(page: { limit: number; offset: number }) {
  const { workspaceId } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', workspaceId, 'scans', page],
    queryFn: ({ signal }) => api.scans(workspaceId, page, signal),
    placeholderData: keepPreviousData,
  })
}

export function useScan(scanId: string) {
  const { workspaceId } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', workspaceId, 'scan', scanId],
    queryFn: ({ signal }) => api.scan(workspaceId, scanId, signal),
    retry: false,
  })
}

export function useFindings(params: { scan_id?: string; severity?: string; limit: number; offset: number }) {
  const { workspaceId } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', workspaceId, 'findings', params],
    queryFn: ({ signal }) => api.findings(workspaceId, params, signal),
    placeholderData: keepPreviousData,
  })
}

export function useAttackPaths(params: { scan_id?: string; limit: number; offset: number }) {
  const { workspaceId } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', workspaceId, 'attack-paths', params],
    queryFn: ({ signal }) => api.attackPaths(workspaceId, params, signal),
    placeholderData: keepPreviousData,
  })
}

export function useInventory() {
  const { workspaceId } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', workspaceId, 'inventory'],
    queryFn: ({ signal }) => api.inventory(workspaceId, signal),
  })
}

export function useAuditEvents(page: { limit: number; offset: number }, enabled: boolean) {
  const { workspaceId } = useWorkspace()
  return useQuery({
    queryKey: ['workspace', workspaceId, 'audit-events', page],
    queryFn: ({ signal }) => api.auditEvents(workspaceId, page, signal),
    placeholderData: keepPreviousData,
    enabled,
  })
}

export function useCreateScan() {
  const { workspaceId } = useWorkspace()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ScanImportRequest) => api.createScan(workspaceId, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] }),
  })
}

export function useAnalyzePolicy() {
  return useMutation({ mutationFn: api.analyzePolicy })
}

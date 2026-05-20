import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query"
import { api } from "./api"

export function useClassifiedPosts(
  filters?: Parameters<typeof api.getClassifiedPosts>[0]
) {
  return useQuery({
    queryKey: ["posts", "classified", filters],
    queryFn: () => api.getClassifiedPosts(filters),
    refetchInterval: 30000,
  })
}

export function useRawPosts(filters?: Parameters<typeof api.getRawPosts>[0]) {
  return useQuery({
    queryKey: ["posts", "raw", filters],
    queryFn: () => api.getRawPosts(filters),
    refetchInterval: 30000,
    staleTime: 30000,
  })
}

export function useStats() {
  return useQuery({
    queryKey: ["stats"],
    queryFn: api.getStats,
    refetchInterval: 30000,
  })
}

export function usePatterns() {
  return useQuery({
    queryKey: ["patterns"],
    queryFn: api.getPatterns,
    refetchInterval: 30000,
  })
}

export function useResolvePattern() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.resolvePattern,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["patterns"] }),
  })
}

export function useSendSlack() {
  return useMutation({
    mutationFn: ({ message, target }: { message: string; target: string }) =>
      api.sendSlack(message, target),
  })
}

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: api.getHealth,
    refetchInterval: 30000,
    retry: 1,
  })
}

export function useScraperStatus() {
  return useQuery({
    queryKey: ["scrapers", "status"],
    queryFn: api.getScraperStatus,
    refetchInterval: 60000,
  })
}

export function useTriggerScraper() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.triggerScraper,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scrapers", "status"] })
      qc.invalidateQueries({ queryKey: ["stats"] })
    },
  })
}

export function useClassifierStatus() {
  return useQuery({
    queryKey: ["classifier", "status"],
    queryFn: api.getClassifierStatus,
    refetchInterval: 30000,
  })
}

export function useRunAllScrapers() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.runAllScrapers,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scrapers", "status"] })
      qc.invalidateQueries({ queryKey: ["classifier", "status"] })
      qc.invalidateQueries({ queryKey: ["stats"] })
    },
  })
}

export function useRunClassifier() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (limit?: number) => api.runClassifier(limit),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["classifier", "status"] })
      qc.invalidateQueries({ queryKey: ["posts"] })
      qc.invalidateQueries({ queryKey: ["stats"] })
      qc.invalidateQueries({ queryKey: ["patterns"] })
    },
  })
}

export function useSchedulerStatus() {
  return useQuery({
    queryKey: ["scheduler", "status"],
    queryFn: api.getSchedulerStatus,
    refetchInterval: 10000,
  })
}

export function usePauseScheduler() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.pauseScheduler,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scheduler", "status"] }),
  })
}

export function useResumeScheduler() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.resumeScheduler,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["scheduler", "status"] }),
  })
}

export function useEscalatePost() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.escalatePost,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["posts", "raw"] })
      qc.invalidateQueries({ queryKey: ["posts", "classified"] })
      qc.invalidateQueries({ queryKey: ["stats"] })
    },
  })
}

export function usePrompt() {
  return useQuery({
    queryKey: ["classifier", "prompt"],
    queryFn: api.getPrompt,
  })
}

export function useUpdatePrompt() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: api.updatePrompt,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["classifier", "prompt"] }),
  })
}

import { zodResolver } from '@hookform/resolvers/zod'
import { CheckCircle2, Code2, LoaderCircle, Play, TriangleAlert } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { FindingCard } from '../components/dashboard/FindingCard'
import { SectionHeader } from '../components/ui/SectionHeader'
import { useAnalyzePolicy } from '../hooks/useIamAnalysis'
import { DEFAULT_POLICY } from '../types/iam'

const PolicyInputSchema = z.object({
  policyText: z.string().min(2, 'Paste an IAM policy document before analyzing.').superRefine((value, context) => {
    try {
      const parsed: unknown = JSON.parse(value)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) context.addIssue({ code: 'custom', message: 'The policy must be a JSON object.' })
    } catch {
      context.addIssue({ code: 'custom', message: 'The policy must be valid JSON.' })
    }
  }),
})

type PolicyInput = z.infer<typeof PolicyInputSchema>

export function AnalyzePage() {
  const mutation = useAnalyzePolicy()
  const { register, handleSubmit, formState: { errors } } = useForm<PolicyInput>({
    resolver: zodResolver(PolicyInputSchema),
    defaultValues: { policyText: JSON.stringify(DEFAULT_POLICY, null, 2) },
  })

  const onSubmit = (values: PolicyInput) => {
    const policy = JSON.parse(values.policyText) as Record<string, unknown>
    mutation.mutate(policy)
  }

  return (
    <div className="page">
      <SectionHeader eyebrow="Investigation / policy analysis" title="Analyze an IAM policy" description="Submit an imported AWS IAM-style JSON document. The current engine returns static risk findings and a clear limitation boundary; it does not simulate live AWS access." action={<span className="read-only-badge"><Code2 size={14} /> Read-only analysis</span>} />
      <div className="analysis-layout">
        <form className="panel policy-editor" onSubmit={handleSubmit(onSubmit)}>
          <div className="panel-heading"><div><span className="eyebrow">Input document</span><h2>Policy JSON</h2></div><span className="mono muted">IAM-style</span></div>
          <label className="field-label" htmlFor="policyText">Policy document</label>
          <textarea id="policyText" className="code-editor" spellCheck={false} {...register('policyText')} />
          {errors.policyText ? <div className="form-error"><TriangleAlert size={15} /> {errors.policyText.message}</div> : null}
          <div className="editor-footer"><span>Validation runs before the request leaves this browser.</span><button className="button button--primary" type="submit" disabled={mutation.isPending}>{mutation.isPending ? <LoaderCircle size={16} className="spin" /> : <Play size={16} />} {mutation.isPending ? 'Analyzing…' : 'Run analysis'}</button></div>
        </form>
        <section className="panel analysis-result">
          <div className="panel-heading"><div><span className="eyebrow">Evidence output</span><h2>Findings</h2></div>{mutation.data ? <span className="result-count">{mutation.data.finding_count} returned</span> : null}</div>
          {mutation.isIdle ? <div className="empty-state"><Code2 size={20} /><div><strong>Ready for inspection</strong><p>Submit the document to receive rule IDs, severity, and statement-level evidence from the backend.</p></div></div> : null}
          {mutation.isError ? <div className="empty-state empty-state--warning"><TriangleAlert size={20} /><div><strong>Analysis request failed</strong><p>{mutation.error.message}</p><span className="mono">Check that the FastAPI service is running on 127.0.0.1:8000.</span></div></div> : null}
          {mutation.data && mutation.data.findings.length === 0 ? <div className="empty-state empty-state--safe"><CheckCircle2 size={20} /><div><strong>No findings in the supported rules</strong><p>The document passed the current static checks. This is not full AWS authorization proof.</p></div></div> : null}
          {mutation.data ? <div className="finding-list">{mutation.data.findings.map((finding, index) => <FindingCard key={`${finding.rule_id}-${index}`} finding={finding} index={index} />)}</div> : null}
          {mutation.data ? <p className="limitation-note">{mutation.data.note}</p> : null}
        </section>
      </div>
    </div>
  )
}

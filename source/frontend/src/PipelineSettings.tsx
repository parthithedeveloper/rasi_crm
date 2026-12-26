import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { get, invalidateCrm, send, type OpportunityStage } from './api'
import { Confirm, ErrorState, Field, Modal, Skeleton, useToast } from './ui'

const path = '/settings/opportunity-stages'
const protectedStages = ['prospecting', 'closed-won', 'closed-lost']

function StageEditor({ stage, close }: { stage?: OpportunityStage; close: () => void }) {
  const toast = useToast()
  const save = useMutation({
    mutationFn: (body: FormData) => send(stage ? 'patch' : 'post', stage ? `${path}/${stage.id}` : path, Object.fromEntries(body)),
    onSuccess: async result => { toast(result.message); await invalidateCrm(); close() },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    save.mutate(new FormData(event.currentTarget))
  }

  return <Modal title={stage ? 'Edit stage' : 'Add stage'} close={close} busy={save.isPending}>
    <form className="modal-body stack" onSubmit={submit}>
      <Field label="Stage name"><input name="name" required maxLength={100} defaultValue={stage?.name} /></Field>
      <Field label="Description"><textarea name="description" maxLength={500} rows={3} defaultValue={stage?.description || ''} /></Field>
      {save.isError && <ErrorState error={save.error} />}
      <div className="modal-actions">
        <button className="button" type="button" disabled={save.isPending} onClick={close}>Cancel</button>
        <button className="button primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save stage'}</button>
      </div>
    </form>
  </Modal>
}

export function PipelineSettings() {
  const [editor, setEditor] = useState<'new' | OpportunityStage>()
  const [removal, setRemoval] = useState<OpportunityStage>()
  const toast = useToast()
  const list = useQuery({ queryKey: ['opportunity-stages'], queryFn: () => get<OpportunityStage[]>(path) })
  const reorder = useMutation({
    mutationFn: (ids: number[]) => send('patch', `${path}/order`, { stage_ids: ids }),
    onSuccess: async result => { await invalidateCrm(); toast(result.message) },
    onError: () => list.refetch(),
  })
  const remove = useMutation({
    mutationFn: (id: number) => send('delete', `${path}/${id}`),
    onSuccess: async result => { toast(result.message); await invalidateCrm(); setRemoval(undefined) },
  })
  const stages = list.data?.data || []

  function shift(index: number, offset: number) {
    const ids = stages.map(stage => stage.id)
    const [id] = ids.splice(index, 1)
    ids.splice(index + offset, 0, id)
    reorder.mutate(ids)
  }

  return <section className="card detail-card">
    <div className="section-head">
      <h2>Opportunity stages</h2>
      <button className="button primary" disabled={!list.data || reorder.isPending} onClick={() => setEditor('new')}><Plus size={17} />Add stage</button>
    </div>
    {list.isPending && <Skeleton />}
    {list.isError && <ErrorState error={list.error} retry={() => list.refetch()} />}
    {reorder.isError && <ErrorState error={reorder.error} />}
    <ol className="stage-settings-list">
      {stages.map((stage, index) => <li key={stage.id}>
        <div><h3>{stage.name}</h3>{stage.description && <p>{stage.description}</p>}</div>
        <div className="actions">
          <button className="button small icon-only" aria-label={`Move ${stage.name} up`} disabled={index === 0 || reorder.isPending} onClick={() => shift(index, -1)}><ChevronUp size={17} /></button>
          <button className="button small icon-only" aria-label={`Move ${stage.name} down`} disabled={index === stages.length - 1 || reorder.isPending} onClick={() => shift(index, 1)}><ChevronDown size={17} /></button>
          <button className="button small icon-only" aria-label={`Edit ${stage.name}`} disabled={reorder.isPending} onClick={() => setEditor(stage)}><Pencil size={16} /></button>
          {!protectedStages.includes(stage.slug) && <button className="button small icon-only danger-outline" aria-label={`Remove ${stage.name}`} disabled={reorder.isPending} onClick={() => {
            remove.reset()
            setRemoval(stage)
          }}><Trash2 size={16} /></button>}
        </div>
      </li>)}
    </ol>
    {editor && <StageEditor stage={editor === 'new' ? undefined : editor} close={() => setEditor(undefined)} />}
    {removal && <Confirm title={`Remove ${removal.name}?`} text="Removing an unused stage also removes its column from the opportunity board."
      confirmLabel="Remove stage" busy={remove.isPending} error={remove.error} close={() => setRemoval(undefined)}
      confirm={() => remove.mutate(removal.id)} destructive />}
  </section>
}

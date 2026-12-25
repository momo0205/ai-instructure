// Appended to the pinned upstream tests/runtime.spec.ts in a temporary checkout.
// Reuses its fake service setup, Feishu event builder and Runtime restart helper.

it('records the research replay', async () => {
  const message = '把副标题改成“浏览网页”'
  const triggerRecord = (trigger: Trigger) => ({
    id: trigger.id,
    text: trigger.text,
    thread: threadKey(trigger.threads[0]!),
    sender: trigger.actor.id,
    addressed: trigger.addressed ?? null
  })
  const decisions = (trigger: Trigger) => runtime.store.decisions
    .byThread(threadKey(trigger.threads[0]!))
    .filter(decision => decision.triggerIds.includes(trigger.id))
  const decisionRecord = (trigger: Trigger) => {
    const decision = decisions(trigger).at(-1)!
    return {
      kind: decision.kind,
      strength: decision.strength,
      reasons: decision.reason,
      ticketId: decision.ticketId ?? null,
      wouldAccept: decision.audit?.would_accept === true
    }
  }
  const setMode = async (mode: 'observe' | 'auto') => {
    const store = runtime.store
    await runtime.settings.save('eval', { ...store.settings().eval, mode }, store.blockRevision('eval'), 'panel')
  }
  const evaluate = async (id: string) => {
    const trigger = feishu(id, message, { mentions: [] })
    await receive(trigger)
    vi.mocked(Commands.prototype.lark).mockResolvedValueOnce({ items: [{ message_id: `om_${id}`, chat_id: CHAT }] })
    await runTool(runtime.masterId, 'orchestrator_eval', { trigger_id: trigger.id })
    const result = await runTool(runtime.masterId, 'orchestrator_eval_decide', {
      trigger_id: trigger.id,
      decision: 'accept',
      title: '文案修订',
      worktree_name: 'copy-fix',
      scope: '改副标题',
      reason: '文案修订符合 copy 规则',
      intent_evidence: message,
      acknowledgement: '收到，修改副标题。',
      rule_assessments: [
        { rule_id: 'copy', matched: true, reason: '请求明确给出替换文案' },
        { rule_id: 'visual', matched: false, reason: '没有视觉设计要求' }
      ],
      direction: {
        implementation_requested: true,
        target_basis: 'specified',
        requires_design_decision: false,
        evidence: message
      }
    })
    return { trigger, result }
  }
  const ticketRecord = (id: string) => {
    const { mandate, assignments } = runtime.store.tickets.get(id)!
    return {
      id,
      mandate: { strength: mandate.strength, via: mandate.basis.via, rules: mandate.basis.rules ?? [], scope: mandate.scope },
      assignments: assignments.map(({ id, state, endedReason }) => ({ id, state, endedReason }))
    }
  }

  await setMode('observe')
  const observed = await evaluate('1')
  const observe = {
    mode: runtime.store.settings().eval.mode,
    trigger: triggerRecord(observed.trigger),
    decision: decisionRecord(observed.trigger),
    tickets: runtime.store.tickets.list().map(ticket => ticket.id)
  }
  expect(observe).toMatchObject({
    mode: 'observe',
    decision: { kind: 'ignore', strength: 'inferred', ticketId: null, wouldAccept: true },
    tickets: []
  })

  await setMode('auto')
  const inferred = await evaluate('2')
  const inferredId = (inferred.result.ticket as { ticket_id: string }).ticket_id
  const auto = {
    mode: runtime.store.settings().eval.mode,
    trigger: triggerRecord(inferred.trigger),
    decision: decisionRecord(inferred.trigger),
    ticket: ticketRecord(inferredId)
  }
  expect(auto).toMatchObject({
    mode: 'auto',
    decision: { kind: 'accept', ticketId: inferredId },
    ticket: { mandate: { strength: 'inferred', via: 'admission', rules: ['copy'] } }
  })

  await setMode('observe')
  const directlyAddressed = feishu('3', message)
  await receive(directlyAddressed)
  const accepted = await route({
    kind: 'accept',
    trigger_id: directlyAddressed.id,
    title: '文案修订',
    worktree_name: 'explicit-copy-fix',
    acknowledgement: '收到，修改副标题。'
  })
  const ticketId = (accepted.ticket as { ticket_id: string }).ticket_id
  const worker = `worker-${ticketId}`
  const explicit = {
    mode: runtime.store.settings().eval.mode,
    trigger: triggerRecord(directlyAddressed),
    decision: decisionRecord(directlyAddressed),
    ticket: ticketRecord(ticketId)
  }
  expect(explicit).toMatchObject({
    mode: 'observe',
    trigger: { addressed: 'mention' },
    decision: { kind: 'accept', ticketId },
    ticket: { mandate: { strength: 'explicit', via: 'addressed' } }
  })

  const followUpTrigger = feishu('4', message, { root_id: 'om_3', mentions: [] })
  const previousTicketCount = runtime.store.tickets.list().length
  await receive(followUpTrigger)
  const disposition = runtime.store.triggers.disposition(followUpTrigger.id)!
  const delivered = relays(worker).find(relay => relay.trigger_id === followUpTrigger.id)
  const followUp = {
    trigger: triggerRecord(followUpTrigger),
    ticketId: disposition.fanout[0],
    deliveredTriggerId: delivered?.trigger_id,
    evaluationId: disposition.evalId ?? null,
    newDecisions: decisions(followUpTrigger).length,
    newTickets: runtime.store.tickets.list().length - previousTicketCount
  }
  expect(followUp).toMatchObject({
    ticketId,
    deliveredTriggerId: followUpTrigger.id,
    evaluationId: null,
    newDecisions: 0,
    newTickets: 0
  })

  const before = ticketRecord(ticketId)
  expect(before.assignments.map(item => item.state)).toEqual(['running'])
  deliveries.mockClear()
  const reopenedRuntime = await restart()
  await reopenedRuntime.ready
  await reopenedRuntime.idle()
  const after = ticketRecord(ticketId)
  const recoveryNote = relays(worker).find(relay => typeof relay.text === 'string' && relay.text.includes('host restarted'))
  expect(after.id).toBe(before.id)
  expect(after.assignments.map(item => item.state)).toEqual(['ended', 'running'])
  expect(after.assignments[0]).toMatchObject({ id: before.assignments[0]!.id, endedReason: 'hostRestarted' })
  expect(after.assignments[1]!.id).not.toBe(before.assignments[0]!.id)
  expect(recoveryNote?.text).toContain('host restarted')

  const restartTrace = {
    before: { ticketId: before.id, assignments: before.assignments },
    after: { ticketId: after.id, assignments: after.assignments },
    recoveryNoteDelivered: recoveryNote?.text
  }

  writeFileSync('.research-replay.json', JSON.stringify({ observe, auto, explicit, followUp, restart: restartTrace }))
})

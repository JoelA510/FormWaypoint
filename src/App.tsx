import { useScheduleBCheck } from './features/use-schedule-b-check'
import { correctionTargets } from './features/check-navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Badge, Button, Card, CardBody, CardHeader, Select } from './components/ui'
import { UploadPanel } from './features/upload-panel'
import { Appearance } from './components/appearance'
import { ChecksPanel, CorrectionLinks, CommodityTable, OverridesPanel, PartOverridesPanel, ShipmentSummary } from './features/review'
import { ExporterProfilePanel, ManualFieldsPanel } from './features/manual-fields'
import { ItemLibraryPanel, ItemMasterUpdatesPanel, type ImportMode } from './features/item-library'
import { BlankFormPanel } from './features/blank-form'
import { CarrierProfiles } from './features/carrier-profiles'
import type { BlankForm } from './carriers/blank-form'
import { mappedAdapter } from './carriers/mapped-form'
import { HistoryPanel, OutputPanel } from './features/output-panel'
import {
  reconcile,
  selectDocumentSet,
  resolveDestinationCountry,
  type ExportControlOverride,
  type RowFigures,
} from './domain/reconcile'
import { indexByPart, libraryChanges, libraryWeights, type ItemLibraryEntry } from './domain/item-library'
import { distinctParts, partKey } from './domain/part-key'
import {
  createScheduleBIndex,
  loadBundledPayload,
  scheduleBIsStale,
  type RawPayload,
  type ScheduleBIndex,
} from './domain/schedule-b'
import { loadInstalledDataset } from './domain/schedule-b/refresh'
import { desktopBridge } from './desktop'
import { localDate } from './lib/report'
import { ScheduleBRefreshPanel } from './features/schedule-b-refresh'
import { BookingSummaryPanel } from './features/booking-summary'
import {
  applyCarrierDefaults,
  buildDraft,
  carriedSettingSources,
  checkDraft,
  defaultSettingSources,
  shippingWeightBasisCheck,
  sourcesAfterEdit,
  unconfirmedSettingChecks,
  type SettingSources,
  defaultShipmentSettings,
  EMPTY_PROFILE,
  type CompanyProfile,
  type ShipmentSettings,
} from './domain/draft'
import {
  CARRIER_LABELS,
  KEYED_CARRIERS,
  detectCarrier,
  getAdapter,
  isKeyedCarrier,
  type ShipmentCarrierId,
} from './carriers/registry'
import {
  localStore,
  PROFILE_STORE_LABEL,
  overrideCodes,
  overrideOriginStatus,
  overrideDescriptions,
  overrideWeights,
  overridesToMap,
  type DgConsignmentRecord,
  type AppearancePreference,
  type OverrideRecord,
  type PartOverrideRecord,
  type PartOverridePatch,
  type ShipmentRecord,
  type ShipmentOutput,
} from './store/local-store'
import { DangerousGoodsPanel } from './features/dangerous-goods'
import { newConsignment, type DgConsignment } from './domain/dangerous-goods/types'
import { ciplSeed } from './domain/dangerous-goods/cipl-seed'
import type { ParsedCipl } from './domain/types'
import { APP_VERSION, exportDiagnostics, setErrorContext } from './lib/error-log'

/**
 * The two workflows this application holds, kept apart on purpose.
 *
 * Conventional export paperwork and dangerous goods paperwork answer different questions and
 * fail in different ways. Putting the lithium battery questions in front of every ordinary
 * shipment would make them noise, and noise is how a hazard question comes to be answered
 * without being read.
 *
 * Data crosses in one direction only: the dangerous goods tab may fill its blank fields from
 * the CIPL loaded here, when asked (ADR 0004). Nothing about dangerous goods comes back.
 */
type Workflow = 'standard' | 'dangerous-goods'

export function App() {
  // Let the upload panel read file drops. Elsewhere, keep WebView2 on the shipment screen.
  useEffect(() => {
    const preventFileNavigation = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
    }
    window.addEventListener('dragover', preventFileNavigation)
    window.addEventListener('drop', preventFileNavigation)
    return () => {
      window.removeEventListener('dragover', preventFileNavigation)
      window.removeEventListener('drop', preventFileNavigation)
    }
  }, [])

  const [workflow, setWorkflow] = useState<Workflow>('standard')
  const [appearance, setAppearance] = useState<AppearancePreference | null>(null)
  const [shipmentFieldsEdited, setShipmentFieldsEdited] = useState(false)
  const [confirmReset, setConfirmReset] = useState<string[] | null>(null)
  useEffect(() => {
    if (confirmReset) document.getElementById('keep-editing')?.focus()
  }, [confirmReset])
  const [parsed, setParsed] = useState<ParsedCipl | null>(null)
  const [blank, setBlank] = useState<BlankForm | null>(null)
  const [confirmedBlank, setConfirmedBlank] = useState(false)
  const [linksReset, setLinksReset] = useState(0)
  function changeBlank(next: BlankForm | null) {
    setBlank(next)
    setConfirmedBlank(false)
  }
  const [carrierId, setCarrierId] = useState<ShipmentCarrierId | null>(null)
  const [profile, setProfile] = useState<CompanyProfile>(EMPTY_PROFILE)
  const [settings, setSettings] = useState<ShipmentSettings>(() => defaultShipmentSettings(getAdapter('numbered')))
  /**
   * Which declared values nobody has chosen for this shipment: the form's starting values, and
   * whatever was carried from the consignee's last one (docs/adr/0007). Per shipment and never
   * saved, like the acknowledgement on the dangerous goods tab: a confirmation remembered is a
   * confirmation nobody gave this time.
   */
  const [settingSources, setSettingSources] = useState<SettingSources>(defaultSettingSources)
  /**
   * The unit of quantity to file each commodity number in, keyed by normalised code.
   *
   * Per shipment rather than saved, and empty unless somebody changes something: the default
   * already follows Schedule B wherever these documents can state it, and a unit remembered
   * from a previous shipment would quietly file goods that were measured differently.
   */
  const [reportingUnits, setReportingUnits] = useState<Record<string, string>>({})
  // Figures and export control entered against this shipment. Session state, not stored: both
  // are statements about one document's rows, and a figure that outlived the document it was
  // entered against would file itself against the next shipment's goods.
  const [rowFigures, setRowFigures] = useState<Record<string, RowFigures>>({})
  const [exportControlByPart, setExportControlByPart] = useState<Record<string, ExportControlOverride>>({})
  const [overrides, setOverrides] = useState<OverrideRecord[]>([])
  const [partOverrides, setPartOverrides] = useState<PartOverrideRecord[]>([])
  const [items, setItems] = useState<ItemLibraryEntry[]>([])
  const [shipments, setShipments] = useState<ShipmentRecord[]>([])
  const [dgConsignments, setDgConsignments] = useState<DgConsignmentRecord[]>([])
  // Held here rather than inside the tab, which unmounts when the other one is shown. A
  // half-entered dangerous goods consignment is measured, weighed, looked-up work; losing it
  // to a glance at the standard flow would be its own kind of data loss.
  const [dgConsignment, setDgConsignment] = useState<DgConsignment>(newConsignment)
  // Which dangerous goods entries the CIPL added, so they can offer its figures. Never
  // persisted: the ids are this session's, and a stale one simply offers nothing.
  const [dgCiplLinks, setDgCiplLinks] = useState<Record<string, string>>({})
  const addDgCiplLinks = useCallback(
    (links: Record<string, string>) => setDgCiplLinks((prev) => ({ ...prev, ...links })),
    [],
  )
  const [scheduleB, setScheduleB] = useState<ScheduleBIndex | null>(null)
  const [diagnostics, setDiagnostics] = useState<string | null>(null)

  // What the local error log records beside each entry: where the app was, never what it read.
  useEffect(() => {
    setErrorContext({ workflow, scheduleB: scheduleB?.generatedAt ?? 'not loaded' })
  }, [workflow, scheduleB])
  const [scheduleBPayload, setScheduleBPayload] = useState<RawPayload | null>(null)
  const [scheduleBError, setScheduleBError] = useState<string | null>(null)
  /**
   * What could not be *read* when the page loaded. Set once and left alone.
   *
   * Kept apart from the write report below because they answer different questions and
   * clear at different times: a later write succeeding says nothing about the reads that
   * failed, and the panels those reads would have filled are still empty. Folding the two
   * together erased this within the first second of every affected session, since the
   * profile autosave fires 400 ms after load.
   */
  const [restoreError, setRestoreError] = useState<string | null>(null)
  /**
   * The most recent write failure, and what it was about.
   *
   * Withdrawn by a later success only where that success is about the *same* thing. Cleared
   * on any success, a failed item library import — whose panel has already reported "N
   * added" and discarded the staged file — was taken off the screen by the profile autosave
   * 400 ms into the next keystroke, leaving no sign the import never landed.
   */
  const [writeError, setWriteError] = useState<{ what: string; message: string } | null>(null)
  /**
   * A form that was generated whose history record was not written.
   *
   * Sticky, like the profile note and for the same reason: it is about an artifact that
   * already exists and an audit row that does not, and no later success makes that untrue.
   * Left on the transient banner, the next part-weight correction withdrew it.
   */
  const [unrecordedShipment, setUnrecordedShipment] = useState<string | null>(null)
  /**
   * Whether the stored profile was actually read.
   *
   * The autosave below is guarded on the profile still being `EMPTY_PROFILE`, which held
   * while a failed read meant a failed write too. It no longer does — a transient failure
   * can leave this screen empty over a database that opens fine a moment later — so the
   * first keystroke would have saved a near-blank profile over the real one. Nothing is
   * written back until something was read.
   */
  const [profileLoaded, setProfileLoaded] = useState(false)
  /**
   * Set when the profile read failed, which is a different thing from a write failing.
   *
   * Sticky, and reported separately, because nothing will write the profile back for the
   * rest of the page's life: autosaving over a form that was never filled from storage
   * would replace the saved profile with whatever is on screen. A successful write to some
   * other store clears the transient banner and must not clear this.
   */
  const [profileUnavailable, setProfileUnavailable] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const keyedCarrier = isKeyedCarrier(carrierId) ? carrierId : null
  // A keyed carrier has no form of its own. The draft still needs an adapter to assemble
  // and check values, so one is used purely as scaffolding and never offered as output.
  const adapter = useMemo(() => blank?.mapping ? mappedAdapter(blank.mapping) : getAdapter(blank?.layout ?? 'numbered'), [blank])
  // Null in the browser build; the whole desktop surface keys off this.
  const bridge = useMemo(() => desktopBridge(), [])
  const scheduleCheck = useScheduleBCheck(bridge, scheduleBPayload, items, payload => {
    setScheduleBPayload(payload)
    setScheduleB(createScheduleBIndex(payload))
  })
  const clearScheduleCheck = scheduleCheck.clear


  /**
   * Runs a store write, saying so when it fails and withdrawing a stale complaint when it
   * does not.
   *
   * Every one of these used to be a bare `await` inside a `void`-ed callback, which was
   * survivable while a store that could be read could also be written. A tab superseded by
   * a newer version in another window breaks that: every write rejects, and an import or a
   * weight correction disappears without a word. And a message about a failure that has
   * since cleared is its own kind of wrong, so a success takes it back down.
   */
  const write = useCallback(
    async (what: string, run: () => Promise<void>, refresh?: () => Promise<void>): Promise<boolean> => {
      try {
        await run()
        setWriteError((prev) => (prev && prev.what !== what ? prev : null))
      } catch (e: unknown) {
        const because = e instanceof Error ? e.message : 'the local database could not be reached'
        setWriteError({ what, message: `${what} could not be saved on this machine: ${because}` })
        // Returned, not only shown. A caller that goes on to report what it wrote — the item
        // library panel says "N added" and throws the staged file away — has to be able to
        // tell that nothing was written.
        return false
      }
      // Refreshing the list on screen is not the obligation the write satisfied. Inside the
      // same try, a committed write whose read-back failed was reported as "could not be
      // saved" — the misreport already fixed for the retention record and for `clearAll`.
      try {
        await refresh?.()
      } catch {
        // The list re-reads on the next load; what was written is written.
      }
      return true
    },
    [],
  )

  // Load the Schedule B dataset and anything saved locally.
  useEffect(() => {
    // On the desktop a previous refresh may have written a newer dataset beside the app;
    // in the browser there is only ever the bundled one.
    void (async () => {
      try {
        const payload = bridge ? await loadInstalledDataset(bridge, loadBundledPayload) : await loadBundledPayload()
        setScheduleBPayload(payload)
        setScheduleB(createScheduleBIndex(payload))
      } catch (e: unknown) {
        setScheduleBError(e instanceof Error ? e.message : 'Schedule B data unavailable.')
      }
    })()

    // Settled rather than all-or-nothing, and reported rather than swallowed. One rejecting
    // read used to discard the other five, so a browser that refused a single store left the
    // profile blank and the retention panel reading "Nothing prepared yet" for consignments
    // still inside their two-year window — with no indication that anything had failed.
    void (async () => {
      const [saved, savedOverrides, savedPartOverrides, savedItems, history, dgHistory, savedAppearance] =
        await Promise.allSettled([
          localStore.getProfile(),
          localStore.listOverrides(),
          localStore.listPartOverrides(),
          localStore.listItems(),
          localStore.listShipments(),
          localStore.listDgConsignments(),
          localStore.getAppearance(),
        ])
      if (saved.status === 'fulfilled') {
        if (saved.value) setProfile(saved.value)
        setProfileLoaded(true)
      } else {
        setProfileUnavailable(true)
      }
      if (savedOverrides.status === 'fulfilled') setOverrides(savedOverrides.value)
      if (savedPartOverrides.status === 'fulfilled') setPartOverrides(savedPartOverrides.value)
      if (savedItems.status === 'fulfilled') setItems(savedItems.value)
      if (history.status === 'fulfilled') setShipments(history.value)
      if (dgHistory.status === 'fulfilled') setDgConsignments(dgHistory.value)

      // A choice made while storage was opening takes precedence over the saved one.
      if (savedAppearance.status === 'fulfilled') setAppearance(current => current ?? savedAppearance.value)

      const failed = [
        [saved, 'the exporter profile'],
        [savedAppearance, 'the appearance preference'],
        [savedOverrides, 'the classification overrides'],
        [savedPartOverrides, 'the per-part weights'],
        [savedItems, 'the item library'],
        [history, 'the shipment history'],
        [dgHistory, 'the dangerous goods retention records'],
      ] as const
      const missing = failed.filter(([result]) => result.status === 'rejected').map(([, label]) => label)
      if (missing.length) {
        setRestoreError(
          `This machine's stored data could not be read: ${missing.join(', ')}. What is shown is incomplete — ` +
            'do not take an empty panel as evidence that nothing was saved. Nothing here re-reads on its own, ' +
            'so reload the page once the database is available again.',
        )
      }
    })()
  }, [bridge])

  // Persist the profile as it is edited; it is reference data, not shipment data.
  useEffect(() => {
    if (!profileLoaded || profile === EMPTY_PROFILE) return
    // Reported, not swallowed. A tab superseded by a newer version in another window can no
    // longer write at all, and edits that vanish without a word are worse than edits that
    // fail loudly.
    const timer = setTimeout(() => void write('The exporter profile', () => localStore.saveProfile(profile)), 400)
    return () => clearTimeout(timer)
  }, [profile, profileLoaded, write])

  const handleParsed = useCallback(
    async (next: ParsedCipl) => {
      setBusy(true)
      setShipmentFieldsEdited(false)
      setConfirmReset(null)
      changeBlank(null)
      setParsed(next)
      setError(null)
      // Everything entered about the *last* document's rows. These goods are measured however
      // this document says they are, and a figure or a classification entered against another
      // shipment's rows must not file itself against these — a repeated part or a repeated
      // commodity number is the common case, not the exception.
      setReportingUnits({})
      setRowFigures({})
      setExportControlByPart({})

      try {
        const header = next.headers[selectDocumentSet(next).set]
        const nextCarrier = detectCarrier(header?.vesselAgent)
        setCarrierId(nextCarrier)

        const base = defaultShipmentSettings(getAdapter('numbered'))
        // Reset before the lookup, not after it.
        //
        // `defaultShipmentSettings` blanks the export-control triplet deliberately — an
        // ECCN is a classification the filer makes per shipment, and one carried over from
        // the last one would be filed against these goods with the export-control check
        // passing on it. Setting the defaults only on the success path left exactly that
        // behind whenever the saved-consignee read failed.
        setSettings(base)
        setSettingSources(defaultSettingSources())

        // Then reuse what was learned about this consignee last time.
        const known = header ? await localStore.getConsignee(header.consignedTo.name) : null
        if (known) {
          setSettings({
            ...base,
            consigneeId: known.consigneeId,
            consigneeType: known.consigneeType,
            partiesRelated: known.partiesRelated,
            destinationCountry: known.destinationCountry ?? '',
          })
          // Marked, so the screen and the checks say these were chosen for another shipment.
          setSettingSources(
            carriedSettingSources(
              { consigneeId: known.consigneeId ?? '', destinationCountry: known.destinationCountry ?? '' },
              known.lastUsed ?? '',
            ),
          )
        }
      } catch (e) {
        // The parse already succeeded; only the saved-consignee lookup can land here. The
        // shipment is still workable, so say what was lost rather than wedging the screen.
        setError(
          e instanceof Error
            ? `Saved consignee details could not be read (${e.message}); enter them by hand.`
            : 'Saved consignee details could not be read; enter them by hand.',
        )
      } finally {
        setBusy(false)
      }
    },
    [],
  )

  const itemsByPart = useMemo(() => indexByPart(items), [items])

  /**
   * Weights available to a format that prints none.
   *
   * The imported item master is the base layer and a weight typed on the review screen
   * overrides it, because a figure a person entered for this shipment is a deliberate act
   * and a library row is a default.
   */
  const unitWeightsByPart = useMemo(
    () => ({ ...libraryWeights(items), ...overrideWeights(partOverrides) }),
    [items, partOverrides],
  )

  /**
   * Commodity numbers entered against a part.
   *
   * Unlike the weights this has no library layer beneath it. The item master's code is
   * reference data the reconciliation *reports on* — where it disagrees with the CIPL that
   * disagreement is the finding — so letting it silently change what gets filed would erase
   * the very check that surfaces it. Only what a person typed goes in here.
   */
  const codesByPart = useMemo(() => overrideCodes(partOverrides), [partOverrides])

  /**
   * The D/F entered against a part (docs/adr/0006). Like the codes, only what a person typed:
   * nothing derives one, and the letter the country of origin gives is used wherever this
   * holds nothing for the part.
   */
  const originStatusByPart = useMemo(() => overrideOriginStatus(partOverrides), [partOverrides])
  const originEntries = useMemo(
    () =>
      Object.fromEntries(
        partOverrides
          .filter((r) => r.originStatus === 'D' || r.originStatus === 'F')
          .map((r) => [
            partKey(r.partNumber),
            {
              status: r.originStatus as 'D' | 'F',
              reason: r.originStatusReason ?? '',
              enteredBy: r.originStatusBy ?? '',
              updatedAt: r.originStatusAt ?? r.updatedAt,
            },
          ]),
      ),
    [partOverrides],
  )

  /** Commodity wording the operator saved, for the keying sheets. Never generated. */
  const descriptionsByPart = useMemo(() => overrideDescriptions(partOverrides), [partOverrides])

  const reconciliation = useMemo(() => {
    if (!parsed) return null
    return reconcile(parsed, scheduleB, {
      eccn: settings.eccn || null,
      sme: settings.sme || null,
      license: settings.license || null,
      overrides: overridesToMap(overrides),
      codesByPart,
      originStatusByPart,
      // Only consulted for formats that state no weights; a printed weight always wins.
      unitWeightsByPart,
      itemsByPart,
      reportingUnits,
      rowFigures,
      exportControlByPart,
      // Only where a form is actually produced. A keyed carrier borrows an adapter as
      // scaffolding for the draft, and reporting how many sheets its commodity table takes
      // describes a document this run does not generate.
      maxRows: blank && !blank.mapping ? adapter.maxCommodityRows : undefined,
    })
  }, [parsed, scheduleB, settings.eccn, settings.sme, settings.license, overrides, codesByPart, originStatusByPart, unitWeightsByPart, itemsByPart, reportingUnits, rowFigures, exportControlByPart, adapter, blank])

  // In the order the invoice lists them, deduped the way every other per-part map keys them,
  // so the override table reads down the document rather than in whatever order a Set produced.
  const shipmentParts = useMemo(() => distinctParts(reconciliation?.mergedLines ?? []), [reconciliation])

  // A figure whose row no longer exists is dropped, not kept. `reconcile` promises the figure
  // *lapses* when the row stops describing the same goods — but an entry left in this record
  // would re-apply itself in full if that row's identity ever came back, which is one cleared
  // per-part ECCN away, and the filer would never have re-entered it.
  useEffect(() => {
    if (!reconciliation) return
    setRowFigures((current) => {
      const live = new Set(reconciliation.sliLines.map((line) => line.rowKey))
      const kept = Object.keys(current).filter((key) => live.has(key))
      if (kept.length === Object.keys(current).length) return current
      return Object.fromEntries(kept.map((key) => [key, current[key]]))
    })
  }, [reconciliation])

  const draft = useMemo(
    () => (reconciliation ? buildDraft(reconciliation, profile, settings, adapter) : null),
    [reconciliation, profile, settings, adapter],
  )

  // The consignee from the draft rather than the header, so the destination country a person
  // confirmed or overrode here is the one the declaration gets too.
  const dgSeed = useMemo(
    () =>
      parsed && reconciliation && draft
        ? ciplSeed(parsed, reconciliation, {
            name: draft.ultimateConsignee.name,
            addressLines: draft.ultimateConsignee.addressLines,
          })
        : null,
    [parsed, reconciliation, draft],
  )

  // The document checks prove what the CIPL says; the draft checks cover the fields a
  // person supplies. Generation is gated on both — reconciled totals alone are not enough
  // to make a form fit to sign.
  const checks = useMemo(
    () =>
      reconciliation && draft
        ? [
            ...reconciliation.checks,
            ...checkDraft(draft, adapter),
            ...unconfirmedSettingChecks(settings, settingSources, resolveDestinationCountry(reconciliation.header)),
            // Only where an SLI is filled: a keyed carrier borrows an adapter and has no such box.
            ...(blank && !blank.mapping ? [shippingWeightBasisCheck(adapter)] : []),
          ]
        : [],
    [reconciliation, draft, adapter, settings, settingSources, blank],
  )
  const canGenerate = useMemo(
    () => checks.length > 0 && checks.every((c) => c.severity !== 'blocking' || c.passed),
    [checks],
  )

  const saveOverride = useCallback(
    async (record: OverrideRecord) => {
      await write(
        'The classification override',
        () => localStore.saveOverride(record),
        async () => setOverrides(await localStore.listOverrides()),
      )
    },
    [write],
  )

  const removeOverride = useCallback(
    async (sourceCode: string) => {
      await write(
        'The removal of the classification override',
        () => localStore.deleteOverride(sourceCode),
        async () => setOverrides(await localStore.listOverrides()),
      )
    },
    [write],
  )

  /**
   * Saves one field of a part's manual values.
   *
   * The merge happens inside the store's transaction, not here. Both fields are edited by two
   * controls in the same table row, and a blur and a click land milliseconds apart — merging
   * against this component's `partOverrides` would build the second write from a snapshot
   * taken before the first landed and silently erase it.
   */
  const savePartOverride = useCallback(
    async (partNumber: string, description: string, patch: PartOverridePatch) => {
      await write(
        `The saved values for part ${partNumber}`,
        () => localStore.savePartOverride(partNumber, description, patch),
        async () => setPartOverrides(await localStore.listPartOverrides()),
      )
    },
    [write],
  )

  const savePartWeight = useCallback(
    (partNumber: string, description: string, netWeightKg: number) =>
      savePartOverride(partNumber, description, { netWeightKg }),
    [savePartOverride],
  )

  const savePartDescription = useCallback(
    (partNumber: string, description: string, sliDescription: string) =>
      savePartOverride(partNumber, description, { sliDescription }),
    [savePartOverride],
  )

  const savePartCode = useCallback(
    (partNumber: string, description: string, exportCode: string, reason: string) =>
      savePartOverride(partNumber, description, { exportCode, reason, enteredBy: profile.signerName.trim() }),
    [savePartOverride, profile.signerName],
  )

  /**
   * Drops the code override, keeping any weight.
   *
   * The store deletes a record left with neither field rather than keeping an empty row, so
   * clearing the code off a code-only part removes it entirely.
   */
  const clearPartCode = useCallback(
    (partNumber: string) => savePartOverride(partNumber, '', { exportCode: '', reason: '', enteredBy: '' }),
    [savePartOverride],
  )

  /** Its own date, because the record's `updatedAt` moves whenever a weight or a code does. */
  const savePartOriginStatus = useCallback(
    (partNumber: string, description: string, originStatus: 'D' | 'F', reason: string) =>
      savePartOverride(partNumber, description, {
        originStatus,
        originStatusReason: reason,
        originStatusBy: profile.signerName.trim(),
        originStatusAt: new Date().toISOString(),
      }),
    [savePartOverride, profile.signerName],
  )

  /** Drops the D/F entry, keeping any weight, code or wording, like `clearPartCode`. */
  const clearPartOriginStatus = useCallback(
    (partNumber: string) =>
      savePartOverride(partNumber, '', {
        originStatus: undefined,
        originStatusReason: '',
        originStatusBy: '',
        originStatusAt: '',
      }),
    [savePartOverride],
  )

  /** What the manual entries would change in the item master, for the export worklist. */
  const pendingLibraryChanges = useMemo(() => libraryChanges(partOverrides, items), [partOverrides, items])

  const librarySource = useMemo(() => {
    const sources = [...new Set(items.map((e) => e.source).filter(Boolean))]
    return sources.length ? sources.join(' + ') : null
  }, [items])

  const handleGenerated = useCallback(async (output: ShipmentOutput) => {
    if (!reconciliation || !parsed || !carrierId) return
    const { header, sliLines } = reconciliation
    const processedAt = new Date().toISOString()
    const record: ShipmentRecord = {
      id: `${header.invoiceNumber}@${processedAt}`,
      invoiceNumber: header.invoiceNumber,
      processedAt,
      carrierId: output.kind === 'bol' ? 'bol' : carrierId,
      fileName: parsed.fileName,
      output,
      consigneeName: header.consignedTo.name,
      destinationCountry: resolveDestinationCountry(header) ?? '',
      totalQuantity: header.totalQuantity,
      totalValueUsd: header.totalValue,
      totalNetWeightKg: header.totalNetWeightKg ?? 0,
      lines: sliLines,
      // The combined list, not `reconciliation.checks` alone: generation was gated on the
      // draft checks too, and an audit record that cannot show the profile and destination
      // were complete at the time is missing half of what it exists to answer.
      checks,
      settings,
    }
    // Reported, not swallowed. This is the audit record for a form that has already been
    // written, and `db()` rejects rather than hanging now — so a tab superseded
    // by a newer version in another window would lose the record while the panel went on
    // saying "Saved to …". The consignee is convenience data and the list on screen is a
    // view; the record is the only one of the three that has to be said out loud.
    try {
      await localStore.saveShipment(record)
      setUnrecordedShipment(null)
    } catch (e: unknown) {
      const because = e instanceof Error ? e.message : 'this machine’s stored data could not be reached'
      setUnrecordedShipment(
        `The form was generated, but this machine did not record the shipment (${because}). The history entry ` +
          'is the audit trail for what was filed — note the invoice number somewhere else.',
      )
    }
    // Two independent things, in their own attempts. Sharing one, a failed consignee write
    // skipped the history refresh after a shipment record that had gone in.
    try {
      if (header.consignedTo.name) {
        await localStore.saveConsignee({
          name: header.consignedTo.name,
          consigneeId: settings.consigneeId,
          consigneeType: settings.consigneeType,
          partiesRelated: settings.partiesRelated,
          destinationCountry: draft?.destinationCountry ?? '',
          lastUsed: new Date().toISOString(),
        })
      }
    } catch {
      // Consignee autofill is convenience data; it is re-offered from the next document.
    }
    try {
      setShipments(await localStore.listShipments())
    } catch {
      // The history list re-reads on the next load.
    }
  }, [reconciliation, parsed, carrierId, settings, draft, checks])

  const handleDgPrepared = useCallback(async (record: DgConsignmentRecord) => {
    await localStore.saveDgConsignment(record)
    // Refreshing the list on screen is not part of the obligation the write satisfies. The
    // caller reports a rejection here as "this machine did not record that it was
    // prepared", which would be false if the record went in and only the read back failed —
    // and would send someone to duplicate evidence that is already on file.
    try {
      setDgConsignments(await localStore.listDgConsignments())
    } catch {
      // The record itself is written, and the list is re-read on the next load — but the
      // panel checks this list to tell a second download of the same consignment from a
      // second preparation of it. Left stale, printing the checklist after the declaration
      // would file a duplicate retention row. So what was written is put in by hand.
      setDgConsignments((prev) => [record, ...prev.filter((r) => r.id !== record.id)])
    }
  }, [])

  const importItemLibrary = useCallback(
    (entries: ItemLibraryEntry[], mode: ImportMode) =>
      write(
        'The imported item library',
        async () => {
          if (mode === 'merge') await localStore.mergeItems(entries)
          else await localStore.replaceItems(entries)
        },
        async () => setItems(await localStore.listItems()),
      ),
    [write],
  )

  const clearItemLibrary = useCallback(async () => {
    if (!window.confirm('Remove the imported item library from this machine?')) return
    await write(
      'The removal of the item library',
      () => localStore.clearItems(),
      () => Promise.resolve(setItems([])),
    )
  }, [write])

  const clearAll = useCallback(async () => {
    if (
      !window.confirm(
        'Delete the saved profile, carriers, blank PDFs, mappings, consignees, overrides, item library and shipment history from this machine? ' +
          'Prepared dangerous goods consignments still inside their two-year retention window are kept — they ' +
          'evidence the retention rule and are only removed once that date has passed.',
      )
    )
      return
    // Reported, not abandoned. `db()` rejects rather than hanging now, so a superseded tab
    // reaches here and threw straight out of the callback: nothing deleted, no panel reset,
    // and a confirmation dialog that had just promised the data was gone.
    let remaining: string[]
    try {
      remaining = await localStore.clearAll()
    } catch (e: unknown) {
      setWriteError({
        what: 'The deletion',
        message:
          e instanceof Error
            ? `Nothing was deleted: ${e.message}`
            : 'Nothing was deleted — this machine’s stored data could not be reached.',
      })
      return
    }
    // Panel by panel, against what actually cleared. Leaving rows on screen that are gone
    // on disk is the same misreport in the other direction — but blanking a panel whose
    // store survived is worse than either: the profile autosave would then write the empty
    // form over the profile the message beside it says is still there.
    const cleared = (label: string): boolean => !remaining.includes(label)
    if (cleared(PROFILE_STORE_LABEL)) {
      setProfile(EMPTY_PROFILE)
      setLinksReset(previous => previous + 1)
      changeBlank(null)
    }
    if (cleared('the classification overrides')) setOverrides([])
    if (cleared('the per-part weights')) setPartOverrides([])
    if (cleared('the item library')) setItems([])
    if (cleared('the shipment history')) setShipments([])
    setWriteError(
      remaining.length
        ? {
            what: 'The deletion',
            message:
              `${remaining.join(', ')} could not be cleared and ${remaining.length === 1 ? 'is' : 'are'} still ` +
              'on this machine; everything else was deleted. Reload the page to see what is left.',
          }
        : null,
    )
    // These describe stored data, and there is none of it now. They are deliberately sticky
    // against writes, so nothing else takes them down: a wiped machine went on saying it
    // had not recorded a shipment, and that an empty panel was not evidence that nothing
    // was saved.
    //
    // Guarded like the panels above: the notice is about a row missing from the shipment
    // history, and a history store that refused to clear still has that gap in it.
    if (cleared('the shipment history')) setUnrecordedShipment(null)
    // The profile pair moves together. Withdrawing the banner while `profileLoaded` stayed
    // false left the guard on the autosave in place with nothing on screen to explain it,
    // so every edit made after the wipe was discarded in silence. Only where the profile
    // store is one of the ones that actually cleared: a write just succeeded against it,
    // so this screen is now the truth about what is stored.
    if (cleared(PROFILE_STORE_LABEL)) {
      clearScheduleCheck()
      setAppearance('system')
      setProfileUnavailable(false)
      setProfileLoaded(true)
    }
    // The retention records survive `clearAll` by design, so the panel is re-read rather
    // than emptied.
    //
    // And the restore banner comes down only once that read has succeeded. It is the one
    // panel a wipe does not refill, so withdrawing the warning before re-reading it took
    // down the only thing on screen saying the list might be short — over a list that is
    // evidence for a retention obligation.
    try {
      setDgConsignments(await localStore.listDgConsignments())
      // And only where every other store cleared as well: the banner lists the stores that
      // could not be *read* at load, and one that has just refused to be cleared is not
      // evidence that its earlier failure has passed.
      if (!remaining.length) setRestoreError(null)
    } catch {
      setRestoreError(
        'The dangerous goods retention records could not be re-read after the deletion. They are kept by ' +
          'design, and what is shown here may be incomplete — reload the page before treating this list as ' +
          'the full set.',
      )
    }
  }, [clearScheduleCheck])

  const blockingChecks = checks.filter(check => !check.passed && check.severity === 'blocking')
  const corrections = (check: (typeof checks)[number]) => reconciliation && draft && parsed &&
    <CorrectionLinks targets={correctionTargets(check, reconciliation, draft, parsed.providesWeights)} />

  const edited = [
    ...(shipmentFieldsEdited ? ['shipment settings'] : []),
    ...(Object.keys(rowFigures).length ? ['commodity row figures'] : []),
    ...(Object.keys(reportingUnits).length ? ['reporting units'] : []),
    ...(Object.keys(exportControlByPart).length ? ['per-part export controls'] : []),
  ]
  function startOver() {
    changeBlank(null)
    setParsed(null)
    setError(null)
    setReportingUnits({})
    setRowFigures({})
    setExportControlByPart({})
    setConfirmReset(null)
    setShipmentFieldsEdited(false)
  }

  return (
    <div className="min-h-dvh">
      <header className="border-b bg-[var(--color-surface)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div>
            <h1 className="text-lg font-semibold">FormWaypoint</h1>
            <p className="text-sm text-[var(--color-ink-soft)]">
              {workflow === 'standard'
                ? 'Commercial invoice & packing list → Shipper’s Letter of Instruction'
                : 'Lithium and sodium batteries by air → Shipper’s Declaration for Dangerous Goods'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Appearance
              value={appearance ?? 'system'}
              onChange={next => {
                setAppearance(next)
                void write('The appearance preference', () => localStore.saveAppearance(next))
              }}
            />
            <Badge tone="pass">runs entirely on this machine</Badge>
            {workflow === 'standard' ? (
              scheduleB ? (
                <Badge tone={scheduleBIsStale(scheduleB.generatedAt) ? 'warn' : 'neutral'}>
                  Schedule B {scheduleB.generatedAt}
                </Badge>
              ) : (
                <Badge tone="warn">{scheduleBError ? 'Schedule B not loaded' : 'loading Schedule B…'}</Badge>
              )
            ) : (
              <Badge tone="neutral">IATA DGR · air</Badge>
            )}
          </div>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 px-5" aria-label="Workflow">
          {(
            [
              ['standard', 'Standard shipping'],
              ['dangerous-goods', 'Dangerous goods — air'],
            ] as [Workflow, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-current={workflow === id ? 'page' : undefined}
              onClick={() => setWorkflow(id)}
              className={
                workflow === id
                  ? 'border-b-2 border-[var(--color-accent)] px-3 py-2 text-sm font-semibold text-[var(--color-ink)]'
                  : 'border-b-2 border-transparent px-3 py-2 text-sm text-[var(--color-ink-soft)] hover:text-[var(--color-ink)]'
              }
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl space-y-4 px-5 py-6">
        {/* Above the tabs, because local storage backs the panels on both of them. */}
        {restoreError ? (
          <p className="rounded-md border border-[var(--color-block)] bg-[var(--color-block-soft)] px-3 py-2 text-sm">
            {restoreError}
          </p>
        ) : null}

        {writeError ? (
          <p className="rounded-md border border-[var(--color-block)] bg-[var(--color-block-soft)] px-3 py-2 text-sm">
            {writeError.message}
          </p>
        ) : null}

        {unrecordedShipment ? (
          <p className="rounded-md border border-[var(--color-block)] bg-[var(--color-block-soft)] px-3 py-2 text-sm">
            {unrecordedShipment}
          </p>
        ) : null}

        {profileUnavailable ? (
          <p className="rounded-md border border-[var(--color-block)] bg-[var(--color-block-soft)] px-3 py-2 text-sm">
            The saved exporter profile could not be read, so nothing typed into it is being written back —
            saving over a form that was never filled from storage would replace the profile that is there.
            Reload the page.
          </p>
        ) : null}

        {workflow === 'dangerous-goods' ? (
          <DangerousGoodsPanel
            profile={profile}
            bridge={bridge}
            records={dgConsignments}
            consignment={dgConsignment}
            onConsignmentChange={setDgConsignment}
            onPrepared={handleDgPrepared}
            cipl={dgSeed}
            ciplLinks={dgCiplLinks}
            onCiplLinks={addDgCiplLinks}
          />
        ) : (
          <>
          {scheduleBError ? (
            <p className="rounded-md border border-[var(--color-warn)] bg-[var(--color-warn-soft)] px-3 py-2 text-sm">
              {scheduleBError} No form can be generated until it loads, because no commodity number can be checked. Run{' '}
              <code className="font-mono text-xs">npm run data:schedule-b</code> to rebuild it.
            </p>
          ) : null}

          {scheduleB && scheduleBIsStale(scheduleB.generatedAt) ? (
            <p className="rounded-md border border-[var(--color-warn)] bg-[var(--color-warn-soft)] px-3 py-2 text-sm">
              The Schedule B dataset was generated {scheduleB.generatedAt}, before the most recent
              January/July revision. Codes retired since then will still pass as active. Rebuild it with{' '}
              <code className="font-mono text-xs">npm run data:schedule-b -- --fetch</code> and redeploy.
            </p>
          ) : null}

          {error ? (
            <p role="alert" className="rounded-md border border-[var(--color-block)] bg-[var(--color-block-soft)] px-3 py-2 text-sm">
              {error}
            </p>
          ) : null}

          {!parsed ? (
            <>
              <UploadPanel onParsed={(p) => void handleParsed(p)} busy={busy} />
              <CarrierProfiles key={linksReset} bridge={bridge} />
              {profileLoaded && <ExporterProfilePanel profile={profile} onProfileChange={setProfile} />}
              {bridge ? (
                <ScheduleBRefreshPanel installed={scheduleBPayload} check={scheduleCheck} />
              ) : null}
              <ItemLibraryPanel
                entries={items}
                scheduleB={scheduleB}
                onImport={importItemLibrary}
                onClear={() => void clearItemLibrary()}
              />
              <ItemMasterUpdatesPanel
                changes={pendingLibraryChanges}
                librarySource={librarySource}
                today={localDate()}
                bridge={bridge}
              />
              <HistoryPanel shipments={shipments} bridge={bridge} onClear={() => void clearAll()} />
            </>
          ) : reconciliation && draft ? (
            <>
              {carrierId && <nav aria-label="Shipment review status" className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 rounded-md border bg-[var(--color-surface)] px-4 py-2 text-sm">
                <span>{blockingChecks.length ? `${blockingChecks.length} blocking check${blockingChecks.length === 1 ? '' : 's'}` : carrierId === 'sli' && !confirmedBlank ? 'Choose and confirm a blank for PDF output' : blank?.mapping ? 'Review the PDF before saving' : 'Ready to generate'}</span>
                <a className="underline" href="#shipment-checks">Review checks ({checks.filter(check => !check.passed).length})</a>
              </nav>}
              <Card>
                <CardHeader
                  title="Carrier"
                  description={
                    carrierId === null
                      ? reconciliation.header.vesselAgent
                        ? `The CIPL names ${reconciliation.header.vesselAgent}. Choose the carrier for this shipment.`
                        : 'The CIPL does not name a carrier. Choose the carrier for this shipment.'
                      : keyedCarrier
                        ? `Key this shipment into ${KEYED_CARRIERS[keyedCarrier].application}.`
                        : reconciliation.header.vesselAgent
                          ? `The CIPL names ${reconciliation.header.vesselAgent}.`
                          : 'Choose the forwarder this shipment is going to.'
                  }
                  actions={
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      id="start-over"
                      onClick={() => {
                        const pending = [...document.querySelectorAll<HTMLElement>('[data-pending-edit]')]
                          .map(el => el.dataset.pendingEdit ?? '').filter(Boolean)
                        const changes = [...new Set([...edited, ...pending])]
                        if (changes.length) setConfirmReset(changes)
                        else startOver()
                      }}
                    >
                      Start over
                    </Button>
                  }
                />
                <CardBody>
                  {confirmReset && (
                    <div role="group" aria-label="Discard shipment edits?" className="mb-3 rounded-md border p-3">
                      <p role="alert" className="mb-2 text-sm">Starting over discards your {confirmReset.join(', ')} for this shipment.</p>
                      <Button id="keep-editing" size="sm" onClick={() => {
                        setConfirmReset(null)
                        document.getElementById('start-over')?.focus()
                      }}>Keep editing</Button>{' '}
                      <Button size="sm" variant="danger" onClick={startOver}>Discard shipment edits</Button>
                    </div>
                  )}
                  <Select
                    value={carrierId ?? ''}
                    disabled={busy}
                    aria-label="Carrier"
                    className="w-auto"
                    onChange={(e) => {
                      const next = e.target.value as ShipmentCarrierId
                      if (carrierId || next !== 'sli') setShipmentFieldsEdited(true)
                      changeBlank(null)
                      setCarrierId(next)
                      setSettings(prev => applyCarrierDefaults(prev, getAdapter('numbered')))
                    }}
                  >
                    <option value="" disabled>Choose a carrier</option>
                    {(Object.keys(CARRIER_LABELS) as ShipmentCarrierId[]).map((id) => (
                      <option key={id} value={id}>
                        {CARRIER_LABELS[id]}
                      </option>
                    ))}
                  </Select>
                  {carrierId === 'sli' && (
                    <BlankFormPanel key={linksReset} blank={blank} bridge={bridge} onChange={changeBlank}
                      confirmed={confirmedBlank} onConfirm={setConfirmedBlank} />
                  )}
                </CardBody>
              </Card>

              <ShipmentSummary parsed={parsed} reconciliation={reconciliation} />
              {carrierId && (
                <>
                  {/*
                    Always shown, unlike the weights-only panel it replaces. A code can need
                    correcting on any document, and the format that prints weights is the one whose
                    codes there is no library figure to check against.
                  */}
                  <PartOverridesPanel
                    reconciliation={reconciliation}
                    weights={unitWeightsByPart}
                    codes={codesByPart}
                    descriptions={descriptionsByPart}
                    weightsNeeded={!parsed.providesWeights}
                    enteredBy={profile.signerName}
                    onSaveWeight={(part, description, weight) => void savePartWeight(part, description, weight)}
                    onSaveCode={(part, description, code, reason) => void savePartCode(part, description, code, reason)}
                    onSaveDescription={(part, description, text) => void savePartDescription(part, description, text)}
                    onClearCode={(part) => void clearPartCode(part)}
                    originEntries={originEntries}
                    onSaveOriginStatus={(part, description, status, reason) =>
                      void savePartOriginStatus(part, description, status, reason)
                    }
                    onClearOriginStatus={(part) => void clearPartOriginStatus(part)}
                  />
                  <CommodityTable
                    previewWholeDollars={blank?.layout === 'columns'}
                    reconciliation={reconciliation}
                    reportingUnits={reportingUnits}
                    onReportingUnitChange={(code, unit) =>
                      setReportingUnits((current) => {
                        // An empty choice is "use the Schedule B default", which is the absence of
                        // an entry rather than an entry saying nothing — otherwise the blank sits
                        // in the record and reads later as a unit somebody picked.
                        const next = { ...current }
                        if (unit) next[code] = unit
                        else delete next[code]
                        return next
                      })
                    }
                    rowFigures={rowFigures}
                    onRowFigureChange={(rowKey, field, value) =>
                      setRowFigures((current) => {
                        // An emptied box is the override taken back, which is the absence of an
                        // entry rather than an entry holding nothing — a row left holding `{}`
                        // reads later as a figure somebody entered.
                        const own = { ...(current[rowKey] ?? {}) }
                        if (value === undefined) delete own[field]
                        else own[field] = value
                        const next = { ...current }
                        if (Object.keys(own).length) next[rowKey] = own
                        else delete next[rowKey]
                        return next
                      })
                    }
                  />
                  <div id="shipment-checks" tabIndex={-1}>
                    <ChecksPanel checks={checks} canGenerate={canGenerate} corrections={corrections} />
                  </div>
                  <OverridesPanel
                    reconciliation={reconciliation}
                    overrides={overrides}
                    onSave={(record) => void saveOverride(record)}
                    onDelete={(sourceCode) => void removeOverride(sourceCode)}
                  />
                  <ManualFieldsPanel
                    hasBlank={!!blank}
                    profile={profile}
                    settings={settings}
                    adapter={adapter}
                    onProfileChange={setProfile}
                    onSettingsChange={(next) => {
                      // A value a person changes is theirs for this shipment, and stops being
                      // reported as a default or a carry-over.
                      setShipmentFieldsEdited(true)
                      setSettingSources((sources) => sourcesAfterEdit(sources, settings, next))
                      setSettings(next)
                    }}
                    settingSources={settingSources}
                    onConfirmSettings={() => { setShipmentFieldsEdited(true); setSettingSources({}) }}
                    parts={shipmentParts}
                    exportControlByPart={exportControlByPart}
                    onExportControlChange={(part, next) =>
                      setExportControlByPart((current) => {
                        const kept = { ...current }
                        if (next.eccn || next.license || next.sme) kept[part] = next
                        else delete kept[part]
                        return kept
                      })
                    }
                  />
                  <OutputPanel
                    blank={confirmedBlank ? blank : null}
                    adapter={adapter}
                    reconciliation={reconciliation}
                    draft={draft}
                    canGenerate={canGenerate}
                    blockers={<>
                      <p>Resolve the following before generating:</p>
                      <ul className="ml-5 list-disc">{blockingChecks.map(check =>
                        <li key={check.id}>{check.id === 'profile-complete' ? 'Required exporter details are missing' : check.title}{corrections(check)}</li>)}</ul>
                      <a className="underline" href="#shipment-checks">Read check details</a>
                    </>}
                    onGenerated={handleGenerated}
                    keyedCarrier={keyedCarrier}
                    bridge={bridge}
                    descriptionsByPart={descriptionsByPart}
                    sourceFile={parsed.fileName}
                    excludedSets={parsed.availableSets.filter((set) => set !== reconciliation.selectedSet)}
                    scheduleB={scheduleB}
                    codesByPart={codesByPart}
                    classificationOverrides={overridesToMap(overrides)}
                    eccn={settings.eccn || null}
                    license={settings.license || null}
                    sme={settings.sme || null}
                    exportControlByPart={exportControlByPart}
                    originStatusByPart={originStatusByPart}
                  />
                  <BookingSummaryPanel
                    header={reconciliation.header}
                    draft={draft}
                    carrier={keyedCarrier ? KEYED_CARRIERS[keyedCarrier].label : undefined}
                  />
                </>
              )}
              <HistoryPanel shipments={shipments} bridge={bridge} onClear={() => void clearAll()} />
            </>
          ) : null}
          </>
        )}
      </main>

      <footer className="mx-auto max-w-6xl px-5 pb-10 text-xs text-[var(--color-ink-faint)]">
        <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>FormWaypoint {APP_VERSION}</span>
          <button
            type="button"
            className="underline hover:text-[var(--color-ink)]"
            onClick={() =>
              void exportDiagnostics(bridge).then(
                (d) => setDiagnostics(`Diagnostics saved to ${d.path ?? d.fileName}`),
                (e: unknown) => setDiagnostics(`Could not export diagnostics: ${e instanceof Error ? e.message : String(e)}`),
              )
            }
          >
            Export diagnostics
          </button>
          {diagnostics ? <span role="status">{diagnostics}</span> : null}
        </p>
        {workflow === 'standard' ? (
          <>
            Documents are parsed and forms are filled in this browser. Nothing is uploaded. Schedule B data comes from
            the U.S. Census Bureau AES commodity file.
          </>
        ) : (
          <>
            Classification, limits and hazard communication follow the IATA Dangerous Goods Regulations as taught in
            the Labelmaster <em>Shipping Lithium Batteries — Excepted &amp; Fully Regulated</em> multimodal course.
            State and operator variations are not held here and must be read separately for every shipment.
          </>
        )}
      </footer>
    </div>
  )
}

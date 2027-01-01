import clsx from 'clsx'
import sharedStyles from './Shared.module.css'
import styles from './RequestForm.module.css'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowUpRight, Check, X } from 'lucide-react'
import { AREAS } from '../../../constant/site'
import { nextDay, todayInBengaluru } from '../../../constant/requests'
import { ApiError, createWebsiteEnquiry } from '../../../lib/api'
import { buildEventOptions, legacyHallMatcher } from '../../../lib/siteContent'
import { useSiteData } from '../../../context/SiteDataContext'
import { Dialog, Picture } from './Views'

export type Selection = { kind: 'booking' | 'enquire'; message?: string; eventId?: string; areaId?: string }
export type OpenForm = (selection: Selection) => void

type FieldKey = 'name' | 'phone' | 'email' | 'address' | 'eventId' | 'startDate' | 'endDate' | 'areaIds' | 'guests' | 'message'
type Errors = Partial<Record<FieldKey, string>>
type SpaceChoice = { id: string; name: string; note?: string; badge?: string; includedWith?: string }

function clean(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function isDate(value: string) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value
}

function validatePhone(phone: string) {
  const compact = phone.replace(/[\s()-]/g, '')
  return phone.length <= 36 && /^(?:\+[1-9]\d{7,14}|\d{10,15})$/.test(compact)
    && (!compact.startsWith('+91') || /^\+91\d{10}$/.test(compact))
}

type RequestProps = { selection: Selection; source: string } & (
  | { inline: true; close?: never }
  | { inline?: false; close: () => void }
)

export function RequestForm({ selection, close, source, inline }: RequestProps) {
  const { kind } = selection
  const booking = kind === 'booking'
  const { functions, halls } = useSiteData()
  const events = useMemo(() => buildEventOptions(functions), [functions])
  const spaces = useMemo<SpaceChoice[]>(() => {
    if (halls.length) return halls.map(hall => ({ id: String(hall.id), name: hall.hall }))
    return AREAS.map(area => ({ id: area.id, name: area.name, badge: area.badge, includedWith: area.includedWith }))
  }, [halls])

  const [eventId, setEventId] = useState(selection.eventId || '')
  const [start, setStart] = useState('')
  const [end, setEnd] = useState('')
  const [choices, setChoices] = useState<string[]>(() => {
    if (!selection.areaId) return []
    if (spaces.some(space => space.id === selection.areaId)) return [selection.areaId]
    const match = spaces.find(space => legacyHallMatcher(selection.areaId || '')(space.name))
    return match ? [match.id] : []
  })
  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState('')
  const [state, setState] = useState<'ready' | 'saving' | 'sent' | 'failed'>('ready')
  const pending = useRef(false)
  const today = todayInBengaluru()
  const error = (key: FieldKey) => errors[key] && <small role="alert" className={styles.error} id={key + '-error'}>{errors[key]}</small>
  const attrs = (key: FieldKey) => ({
    name: key, 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? key + '-error' : undefined,
  })

  // If a legacy area id (for example "grand-hall") was passed before live halls
  // arrived, point it at the matching backend hall once the data loads.
  useEffect(() => {
    setChoices(previous => {
      let changed = false
      const mapped = previous.map(id => {
        if (spaces.some(space => space.id === id)) return id
        const match = spaces.find(space => legacyHallMatcher(id)(space.name))
        if (match) { changed = true; return match.id }
        return id
      })
      return changed ? Array.from(new Set(mapped)) : previous
    })
  }, [spaces])

  const areaIds = useMemo(() => {
    const ids = new Set(choices.filter(id => spaces.some(space => space.id === id)))
    for (const space of spaces) {
      if (space.includedWith && ids.has(space.includedWith)) ids.add(space.id)
    }
    return Array.from(ids)
  }, [choices, spaces])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    if (pending.current || state === 'sent' || state === 'saving') return
    const fields = new FormData(form)
    const value = (name: string) => String(fields.get(name) || '')
    const name = clean(value('name'))
    const phone = clean(value('phone'))
    const email = clean(value('email'))
    const address = clean(value('address'))
    const message = clean(value('message'))
    const guests = Number(value('guests'))
    const issues: Errors = {}

    if (!name || name.length > 150) issues.name = 'Enter your full name.'
    if (!validatePhone(phone)) issues.phone = 'Enter a full phone number, including the country code.'

    let service = 'General Enquiry'
    let enquiryMessage = message
    let chosenEvent = ''

    if (booking) {
      if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)) {
        issues.email = 'Please check your email address.'
      }
      if (address.length > 500) issues.address = 'Keep your address under 500 characters.'
      const selectedFunction = events.find(item => item.id === eventId)
      if (!selectedFunction) issues.eventId = 'Select a function.'
      else chosenEvent = selectedFunction.label
      if (!isDate(start) || start < today) issues.startDate = 'Choose today or a future date in Bengaluru.'
      if (end && (!isDate(end) || end <= start)) issues.endDate = 'Choose an end date after the start date.'
      if (!choices.length || !areaIds.length) issues.areaIds = 'Choose at least one space.'
      if (!Number.isSafeInteger(guests) || guests < 1) issues.guests = 'Enter a positive whole number.'

      if (Object.keys(issues).length === 0) {
        const selectedSpaces = spaces.filter(space => areaIds.includes(space.id)).map(space => space.name)
        const lines = [
          'Booking request from the Aarambika website',
          'Function: ' + chosenEvent,
          'Preferred date: ' + start,
          end ? 'End date: ' + end : '',
          'Spaces: ' + selectedSpaces.join(', '),
          'Approximate guests: ' + guests,
          address ? 'Address: ' + address : '',
          'The preferred date is subject to availability and team confirmation.',
        ].filter(Boolean)
        service = chosenEvent
        enquiryMessage = lines.join('\n')
      }
    } else if (!message || message.length > 2000) {
      issues.message = 'Enter a message of up to 2,000 characters.'
    }

    setErrors(issues)
    setFormError('')
    if (Object.keys(issues).length) {
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    pending.current = true
    setState('saving')
    try {
      await createWebsiteEnquiry({
        name,
        mobile: phone,
        email: booking ? email : '',
        service,
        message: enquiryMessage,
        from: source || 'website',
      })
      setState('sent')
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-confirmation]')?.focus())
    } catch (caught) {
      const apiError = caught instanceof ApiError ? caught : null
      setFormError(apiError?.message || 'We could not confirm delivery. Check your connection and try again.')
      setState('failed')
    } finally {
      pending.current = false
    }
  }

  const body = (
    <div className={styles.requestBody} data-lenis-prevent={!inline || undefined}>
      {state === 'sent' ? <div data-confirmation className={styles.confirmation} tabIndex={-1} role="status">
        <Check size={34}/><h2>Thank you.</h2>
        <p>{booking ? 'We received your request and will call to check your date.' : 'Our team will call you back.'}</p>
        {inline ? <a data-btn className={sharedStyles.btn} href="/">Back to Aarambika</a>
          : <button data-btn className={sharedStyles.btn} onClick={close}>Back to Aarambika</button>}
      </div> : <>
        <h2>{booking ? 'Booking request' : 'Make an enquiry'}</h2>
        <p>{booking ? 'Tell us about your celebration.' : 'Leave a message so we can call you back.'} Required fields are marked *.</p>
        <form onSubmit={submit} noValidate aria-busy={state === 'saving'} onChange={e => {
          const key = e.target.getAttribute('name')
          if (!key) return
          setErrors(previous => ({ ...previous, [key]: undefined }))
          if (formError) setFormError('')
        }}>
          <fieldset disabled={state === 'saving'} className={styles.formGrid}>
            <label>Full name *<input {...attrs('name')} autoComplete="name" required maxLength={150}/>{error('name')}</label>
            {booking && <label>Email address<input {...attrs('email')} type="email" autoComplete="email" maxLength={254}/>{error('email')}</label>}
            <label>{booking ? 'Phone' : 'Mobile'} number *<input {...attrs('phone')} type="tel" autoComplete="tel" defaultValue="+91 " maxLength={36} required/>{error('phone')}</label>
            {booking ? <>
              <label>Address<textarea {...attrs('address')} placeholder="Area, city and PIN code" rows={1} maxLength={500}/>{error('address')}</label>
              <label data-full className={sharedStyles.full}>Function *
                <select {...attrs('eventId')} required value={eventId} onChange={e => {
                  setEventId(e.target.value)
                  if (start < today) { setStart(''); setEnd('') }
                  setErrors(previous => ({ ...previous, eventId: undefined, startDate: undefined }))
                }}>
                  <option value="">Select a function</option>
                  {events.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
                </select>{error('eventId')}
              </label>
              <label>Event date *<input type="date" {...attrs('startDate')} min={today} value={start} required onChange={e => {
                setStart(e.target.value)
                if (!e.target.value || (end && end <= e.target.value)) setEnd('')
              }}/>{error('startDate')}</label>
              <label>End date <small>Optional, for multi-day functions</small><input type="date" {...attrs('endDate')} min={nextDay(start || today)} value={end} onChange={e => setEnd(e.target.value)}/>{error('endDate')}</label>
              <fieldset data-full className={clsx(styles.areas, sharedStyles.full)}>
                <legend>Select all the spaces you would like for your event *</legend>
                {spaces.map(space => {
                  const included = !!space.includedWith && choices.includes(space.includedWith)
                  return <label key={space.id}>
                    <input type="checkbox" {...attrs('areaIds')} value={space.id} disabled={included} checked={areaIds.includes(space.id)}
                      onChange={e => {
                        setChoices(e.target.checked ? [...choices, space.id] : choices.filter(id => id !== space.id))
                        setErrors(previous => ({ ...previous, areaIds: undefined }))
                      }}/>
                    <span>{space.name}{space.badge && <small>{space.badge}</small>}{space.note && <small>{space.note}</small>}</span>
                  </label>
                })}
                {error('areaIds')}
              </fieldset>
              <label data-full className={sharedStyles.full}>Approximate guests *
                <input {...attrs('guests')} type="number" min={1} step={1} inputMode="numeric" placeholder="150" required/> {error('guests')}
              </label>
              <p data-full className={sharedStyles.full} aria-live="polite"><strong>{areaIds.length} {areaIds.length === 1 ? 'space' : 'spaces'} selected</strong> {spaces.filter(space => areaIds.includes(space.id)).map(space => space.name).join(', ')}</p>
              <p data-full className={sharedStyles.full}>Your date is subject to availability and staff confirmation. This request does not reserve a date.</p>
            </> : <label data-full className={sharedStyles.full}>Your message *
              <textarea {...attrs('message')} defaultValue={selection.message} rows={5} required maxLength={2000} placeholder="Can I visit the rooftop garden this Saturday?"/>{error('message')}
            </label>}
            <p data-full className={sharedStyles.full}>We use your details to respond to this request. <a href="/privacy" target="_blank" rel="noopener">Privacy notice</a></p>
            {(state === 'failed' || formError) && <p role="alert" data-full className={clsx(styles.error, sharedStyles.full)}>{formError || 'We could not confirm delivery. Check your connection and try again.'}</p>}
            <button data-btn data-full className={clsx(sharedStyles.btn, sharedStyles.full)} type="submit">{state === 'saving' ? 'Sending…' : booking ? 'Send booking request' : 'Send enquiry'} <ArrowUpRight/></button>
          </fieldset>
        </form>
      </>}
    </div>
  )
  if (inline) return body

  return <Dialog label={booking ? 'Booking request' : 'Enquiry'} close={close} className={styles.request}>
    <button className={clsx(sharedStyles.close, sharedStyles.circle)} aria-label="Close form" onClick={close}><X /></button>
    <div className={styles.requestArt}>
      <Picture src={booking ? '/images/celebration-wedding.jpg' : '/images/arrival-gate.jpg'} alt="" />
      <small>Concept render</small>
    </div>
    {body}
  </Dialog>
}

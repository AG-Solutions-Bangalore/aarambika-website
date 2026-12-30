import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import clsx from 'clsx';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  IndianRupee,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ApiError } from '../../lib/api';
import {
  BOOKING_STATUSES,
  createBooking,
  deleteBookingTime,
  getActiveFunctions,
  getActiveHalls,
  getAllBookings,
  getBooking,
  getFunctionsPage,
  getHallsPage,
  invalidateBookings,
  updateBooking,
  updateBookingStatus,
  type Booking,
  type BookingPayload,
  type FunctionItem,
  type Hall,
} from './crmApi';
import {
  bookingStatusTone,
  canonicalBookingStatus,
  errorMessage,
  formatCompactMoney,
  formatDateRange,
  formatMoney,
  initials,
  timeInputValue,
  timeLabel,
  todayISO,
} from './crmUtils';
import {
  ConfirmDialog,
  EmptyState,
  LoadingState,
  Modal,
  Pagination,
  Spinner,
  useToast,
} from './crmUi';
import styles from './Crm.module.css';

const PAGE_SIZE = 8;

type BookingModalState = { mode: 'new' } | { mode: 'edit'; id: number } | null;

type EditableTime = {
  key: string;
  id?: number;
  from: string;
  to: string;
};

function emptyTime(): EditableTime {
  return {
    key: 'time-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
    from: '',
    to: '',
  };
}

/* -------------------------------------------------------------------------- */
/* Bookings page                                                               */
/* -------------------------------------------------------------------------- */

export default function CrmBookings({
  autoNewRequest,
  onAutoNewHandled,
}: {
  autoNewRequest: number;
  onAutoNewHandled: () => void;
}) {
  const { notify } = useToast();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [functions, setFunctions] = useState<FunctionItem[]>([]);
  const [halls, setHalls] = useState<Hall[]>([]);
  const [activeFunctions, setActiveFunctions] = useState<FunctionItem[]>([]);
  const [activeHalls, setActiveHalls] = useState<Hall[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [auxError, setAuxError] = useState(false);
  const [modal, setModal] = useState<BookingModalState>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [functionFilter, setFunctionFilter] = useState('');
  const [page, setPage] = useState(1);
  const [statusBusyId, setStatusBusyId] = useState<number | null>(null);

  const load = useCallback(async (force = false, initial = false) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    setError('');
    const [bookingRes, activeFnRes, activeHallRes, fnPageRes, hallPageRes] = await Promise.allSettled([
      getAllBookings(force),
      getActiveFunctions(),
      getActiveHalls(),
      getFunctionsPage({ perPage: 100 }),
      getHallsPage({ perPage: 100 }),
    ]);

    if (bookingRes.status === 'fulfilled') {
      setBookings(bookingRes.value);
    } else {
      setError(errorMessage(bookingRes.reason, 'We could not load bookings right now.'));
    }
    if (activeFnRes.status === 'fulfilled') setActiveFunctions(activeFnRes.value);
    if (activeHallRes.status === 'fulfilled') setActiveHalls(activeHallRes.value);
    if (fnPageRes.status === 'fulfilled') setFunctions(fnPageRes.value.items);
    if (hallPageRes.status === 'fulfilled') setHalls(hallPageRes.value.items);
    setAuxError(
      activeFnRes.status === 'rejected'
      || activeHallRes.status === 'rejected'
      || fnPageRes.status === 'rejected'
      || hallPageRes.status === 'rejected',
    );
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    void load(true, true);
  }, [load]);

  useEffect(() => {
    if (autoNewRequest > 0) {
      setModal({ mode: 'new' });
      onAutoNewHandled();
    }
  }, [autoNewRequest, onAutoNewHandled]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, functionFilter]);

  const functionMap = useMemo(
    () => new Map(functions.map(item => [String(item.id), item.functions])),
    [functions],
  );
  const hallMap = useMemo(
    () => new Map(halls.map(item => [String(item.id), item.hall])),
    [halls],
  );

  const functionName = useCallback(
    (id: string) => functionMap.get(String(id)) || (id ? 'Function #' + id : 'Function not set'),
    [functionMap],
  );
  const hallName = useCallback(
    (id: string) => hallMap.get(String(id)) || 'Hall #' + id,
    [hallMap],
  );

  const stats = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let value = 0;
    for (const booking of bookings) {
      const status = canonicalBookingStatus(booking.booking_status);
      if (status === 'Pending') pending += 1;
      if (status === 'Confirmed') confirmed += 1;
      value += Number.isFinite(booking.booking_amount) ? booking.booking_amount : 0;
    }
    return { pending, confirmed, value };
  }, [bookings]);

  const functionOptions = useMemo(() => {
    const ids = Array.from(new Set(bookings.map(booking => booking.booking_function_id).filter(Boolean)));
    return ids
      .map(id => ({ id, label: functionName(id) }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [bookings, functionName]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return bookings.filter(booking => {
      if (statusFilter && canonicalBookingStatus(booking.booking_status) !== statusFilter) return false;
      if (functionFilter && String(booking.booking_function_id) !== functionFilter) return false;
      if (!query) return true;
      const text = [
        booking.id,
        booking.booking_full_name,
        booking.booking_mobile_no,
        booking.booking_email_id,
        booking.booking_address,
        functionName(booking.booking_function_id),
        ...booking.booking_hall_ids.map(hallName),
      ].join(' ').toLowerCase();
      return text.includes(query);
    });
  }, [bookings, search, statusFilter, functionFilter, functionName, hallName]);

  const lastPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, lastPage);
  const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  const hasFilters = Boolean(search.trim() || statusFilter || functionFilter);

  const clearFilters = () => {
    setSearch('');
    setStatusFilter('');
    setFunctionFilter('');
  };

  const handleStatusChange = async (booking: Booking, nextStatus: string) => {
    const current = canonicalBookingStatus(booking.booking_status);
    if (nextStatus === current || statusBusyId !== null) return;
    setStatusBusyId(booking.id);
    try {
      await updateBookingStatus(booking.id, nextStatus);
      setBookings(prev => prev.map(row => row.id === booking.id ? { ...row, booking_status: nextStatus } : row));
      invalidateBookings();
      notify((booking.booking_full_name || 'Booking') + ' marked ' + nextStatus.toLowerCase() + '.', 'success');
    } catch (err) {
      notify(errorMessage(err, 'Could not update the booking status. Please try again.'), 'error');
    } finally {
      setStatusBusyId(null);
    }
  };

  const handleSaved = () => {
    setModal(null);
    invalidateBookings();
    void load(true, false);
  };

  const statCards = [
    { label: 'Total bookings', value: String(bookings.length), icon: CalendarDays },
    { label: 'Pending', value: String(stats.pending), icon: Clock3 },
    { label: 'Confirmed', value: String(stats.confirmed), icon: CheckCircle2 },
    { label: 'Booking value', value: formatCompactMoney(stats.value), icon: IndianRupee, title: formatMoney(stats.value) },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div>
          <p className={styles.pageEyebrow}>Guest reservations</p>
          <h1 className={styles.pageTitle}>Bookings</h1>
          <p className={styles.pageSubtitle}>
            Every enquiry, confirmation and event day — kept in one clear, searchable list.
          </p>
        </div>
        <div className={styles.pageActions}>
          <button
            type="button"
            className={styles.btnSoft}
            onClick={() => void load(true, false)}
            disabled={refreshing || loading}
          >
            {refreshing ? <Spinner size={16} /> : <RefreshCw size={16} aria-hidden="true" />}
            Refresh
          </button>
          <button type="button" className={styles.btnPrimary} onClick={() => setModal({ mode: 'new' })}>
            <Plus size={17} aria-hidden="true" /> New booking
          </button>
        </div>
      </header>

      <section className={styles.miniStatGrid} aria-label="Bookings summary">
        {statCards.map(({ label, value, icon: Icon, title }) => (
          <article key={label} className={styles.miniStat}>
            <span className={styles.miniStatIcon}><Icon size={18} aria-hidden="true" /></span>
            <span>
              <small>{label}</small>
              <strong title={title}>{value}</strong>
            </span>
          </article>
        ))}
      </section>

      {auxError && (
        <div className={styles.noticeWarning} role="status">
          <AlertTriangle size={17} aria-hidden="true" />
          <span>Some hall or function options could not be loaded. Refresh before editing a booking.</span>
          <button type="button" className={styles.noticeAction} onClick={() => void load(true, false)} disabled={refreshing}>
            Retry
          </button>
        </div>
      )}

      <section className={clsx(styles.card, styles.catalogCard)}>
        <div className={styles.bookingToolbar}>
          <div className={styles.filterSearch}>
            <Search size={17} className={styles.searchIcon} aria-hidden="true" />
            <input
              className={styles.searchInput}
              type="search"
              value={search}
              onChange={event => setSearch(event.target.value)}
              placeholder="Search guest, mobile, function or hall…"
              aria-label="Search bookings"
            />
            {search && (
              <button type="button" className={styles.searchClear} onClick={() => setSearch('')} aria-label="Clear search">
                <X size={15} />
              </button>
            )}
          </div>
          <select
            className={clsx(styles.select, styles.filterSelect)}
            value={statusFilter}
            onChange={event => setStatusFilter(event.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {BOOKING_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}
          </select>
          <select
            className={clsx(styles.select, styles.filterSelect)}
            value={functionFilter}
            onChange={event => setFunctionFilter(event.target.value)}
            aria-label="Filter by function"
          >
            <option value="">All functions</option>
            {functionOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
          </select>
          {hasFilters && (
            <button type="button" className={styles.btnGhostSm} onClick={clearFilters}>
              <X size={14} aria-hidden="true" /> Clear
            </button>
          )}
        </div>

        {loading ? (
          <LoadingState label="Loading bookings…" />
        ) : error && bookings.length === 0 ? (
          <EmptyState
            icon={<AlertTriangle size={24} />}
            title="Could not load bookings"
            message={error}
            action={
              <button type="button" className={styles.btnPrimary} onClick={() => void load(true, true)}>
                <RefreshCw size={16} aria-hidden="true" /> Try again
              </button>
            }
          />
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={<CalendarDays size={24} />}
            title="No bookings yet"
            message="When a guest reserves a date, their booking will appear here. You can also add one manually."
            action={
              <button type="button" className={styles.btnPrimary} onClick={() => setModal({ mode: 'new' })}>
                <Plus size={16} aria-hidden="true" /> New booking
              </button>
            }
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Search size={24} />}
            title="No bookings match these filters"
            message="Try a different name, number or function — or clear the filters to see every booking."
            action={
              <button type="button" className={styles.btnSoft} onClick={clearFilters}>
                Clear filters
              </button>
            }
          />
        ) : (
          <>
            {error && (
              <div className={styles.noticeWarning} role="status">
                <AlertTriangle size={17} aria-hidden="true" />
                <span>{error}</span>
                <button type="button" className={styles.noticeAction} onClick={() => void load(true, false)}>
                  Retry
                </button>
              </div>
            )}
            <div className={styles.tableScroll}>
              <table className={clsx(styles.table, styles.bookingTable)}>
                <thead>
                  <tr>
                    <th>Guest</th>
                    <th>Event &amp; schedule</th>
                    <th>Halls</th>
                    <th>Amount</th>
                    <th>Status</th>
                    <th className={styles.thRight}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {paged.map(booking => {
                    const currentStatus = canonicalBookingStatus(booking.booking_status);
                    const tone = bookingStatusTone(currentStatus);
                    const busy = statusBusyId === booking.id;
                    const hallNames = booking.booking_hall_ids.map(hallName);
                    return (
                      <tr key={booking.id}>
                        <td>
                          <div className={styles.personCell}>
                            <span className={styles.personAvatar} aria-hidden="true">{initials(booking.booking_full_name)}</span>
                            <span>
                              <strong>{booking.booking_full_name || 'Unnamed guest'}</strong>
                              <small>{booking.booking_mobile_no || 'No mobile number'}</small>
                              {booking.booking_email_id && <small>{booking.booking_email_id}</small>}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className={styles.cellStrong}>{functionName(booking.booking_function_id)}</span>
                          <small className={styles.cellSub}>
                            {formatDateRange(booking.booking_from_date, booking.booking_to_date)}
                          </small>
                          {booking.times.length > 0 && (
                            <div className={styles.timeChips}>
                              {booking.times.map((time, index) => (
                                <span key={time.id ?? index} className={styles.timeChip}>
                                  <Clock3 size={12} aria-hidden="true" />
                                  {timeLabel(time.booking_from_time)} – {timeLabel(time.booking_to_time)}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td>
                          {hallNames.length ? (
                            <div className={styles.hallChips}>
                              {hallNames.map(name => <span key={name} className={styles.hallChip}>{name}</span>)}
                            </div>
                          ) : (
                            <span className={styles.mutedText}>Not assigned</span>
                          )}
                        </td>
                        <td className={styles.cellAmount}>{formatMoney(booking.booking_amount)}</td>
                        <td>
                          <div className={styles.statusCell}>
                            <select
                              className={clsx(styles.statusSelect, styles['status_' + tone])}
                              value={currentStatus}
                              onChange={event => void handleStatusChange(booking, event.target.value)}
                              disabled={busy || statusBusyId !== null}
                              aria-label={'Booking status for ' + (booking.booking_full_name || 'booking #' + booking.id)}
                            >
                              {BOOKING_STATUSES.map(status => <option key={status} value={status}>{status}</option>)}
                            </select>
                            {busy && <Spinner size={15} />}
                          </div>
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            <button
                              type="button"
                              className={styles.btnSoftSm}
                              onClick={() => setModal({ mode: 'edit', id: booking.id })}
                            >
                              <Pencil size={14} aria-hidden="true" /> Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              page={safePage}
              lastPage={lastPage}
              total={filtered.length}
              from={filtered.length ? (safePage - 1) * PAGE_SIZE + 1 : null}
              to={Math.min(safePage * PAGE_SIZE, filtered.length)}
              onChange={nextPage => setPage(nextPage)}
            />
          </>
        )}
      </section>

      {modal && (
        <BookingFormModal
          bookingId={modal.mode === 'edit' ? modal.id : 'new'}
          activeFunctions={activeFunctions}
          activeHalls={activeHalls}
          allFunctions={functions}
          allHalls={halls}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Booking create / edit dialog                                                */
/* -------------------------------------------------------------------------- */

function BookingFormModal({
  bookingId,
  activeFunctions,
  activeHalls,
  allFunctions,
  allHalls,
  onClose,
  onSaved,
}: {
  bookingId: number | 'new';
  activeFunctions: FunctionItem[];
  activeHalls: Hall[];
  allFunctions: FunctionItem[];
  allHalls: Hall[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = bookingId !== 'new';
  const { notify } = useToast();

  const [fromDate, setFromDate] = useState(todayISO());
  const [toDate, setToDate] = useState('');
  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [functionId, setFunctionId] = useState('');
  const [hallIds, setHallIds] = useState<string[]>([]);
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState('Pending');
  const [times, setTimes] = useState<EditableTime[]>([]);
  const [initialLoading, setInitialLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pendingDeleteTime, setPendingDeleteTime] = useState<EditableTime | null>(null);
  const [deletingTime, setDeletingTime] = useState(false);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    setInitialLoading(true);
    setLoadError('');
    getBooking(bookingId)
      .then(booking => {
        if (!active) return;
        setFromDate(booking.booking_from_date || todayISO());
        setToDate(booking.booking_to_date || '');
        setFullName(booking.booking_full_name || '');
        setMobile(booking.booking_mobile_no || '');
        setEmail(booking.booking_email_id || '');
        setAddress(booking.booking_address || '');
        setFunctionId(booking.booking_function_id || '');
        setHallIds(booking.booking_hall_ids);
        setAmount(booking.booking_amount ? String(booking.booking_amount) : '');
        setStatus(canonicalBookingStatus(booking.booking_status));
        setTimes(booking.times.map((time, index) => ({
          key: 'existing-' + (time.id ?? index),
          id: time.id,
          from: timeInputValue(time.booking_from_time),
          to: timeInputValue(time.booking_to_time),
        })));
      })
      .catch(err => {
        if (active) setLoadError(errorMessage(err, 'We could not load this booking.'));
      })
      .finally(() => {
        if (active) setInitialLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId, isEdit]);

  const clearFieldError = (key: string) => {
    setFieldErrors(prev => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const toggleHall = (id: string) => {
    setHallIds(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]);
  };

  const addTimeRow = () => {
    setTimes(prev => [...prev, emptyTime()]);
  };

  const updateTimeRow = (key: string, patch: Partial<Pick<EditableTime, 'from' | 'to'>>) => {
    setTimes(prev => prev.map(time => time.key === key ? { ...time, ...patch } : time));
    clearFieldError('time:' + key);
  };

  const removeTimeRow = (time: EditableTime) => {
    if (time.id !== undefined) {
      setPendingDeleteTime(time);
      return;
    }
    setTimes(prev => prev.filter(row => row.key !== time.key));
  };

  const confirmDeleteSavedTime = async () => {
    const target = pendingDeleteTime;
    if (!target || target.id === undefined) return;
    setDeletingTime(true);
    try {
      await deleteBookingTime(target.id);
      setTimes(prev => prev.filter(row => row.key !== target.key));
      setPendingDeleteTime(null);
      notify('Time slot removed from the booking.', 'success');
    } catch (err) {
      notify(errorMessage(err, 'Could not remove that time slot. Please try again.'), 'error');
    } finally {
      setDeletingTime(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    const errors: Record<string, string> = {};

    if (!fromDate) errors.booking_from_date = 'Choose the event start date.';
    if (toDate && fromDate && toDate < fromDate) errors.booking_to_date = 'End date cannot be before the start date.';
    if (!fullName.trim()) errors.booking_full_name = 'Enter the guest’s full name.';
    const digits = mobile.replace(/\D/g, '');
    if (!mobile.trim()) errors.booking_mobile_no = 'Enter the guest’s mobile number.';
    else if (digits.length < 10 || digits.length > 15) errors.booking_mobile_no = 'Enter a valid mobile number with 10 to 15 digits.';
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.booking_email_id = 'Enter a valid email address.';
    }
    if (!functionId) errors.booking_function_id = 'Select a function for this booking.';
    const amountNumber = Number(amount);
    if (amount.trim() === '') errors.booking_amount = 'Enter the booking amount.';
    else if (!Number.isFinite(amountNumber) || amountNumber < 0) errors.booking_amount = 'Enter a valid amount of zero or more.';

    times.forEach((time, index) => {
      if (!time.from && !time.to) return;
      if (!time.from || !time.to) {
        errors['time:' + time.key] = 'Add both a start and end time for slot ' + (index + 1) + ', or remove the row.';
      } else if (time.to <= time.from) {
        errors['time:' + time.key] = 'The end time for slot ' + (index + 1) + ' must be after its start time.';
      }
    });

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setFormError('Please check the highlighted details and try again.');
      return;
    }

    const payloadTimes = times
      .filter(time => time.from && time.to)
      .map(time => ({
        ...(time.id !== undefined ? { id: time.id } : {}),
        booking_from_time: time.from,
        booking_to_time: time.to,
      }));

    const payload: BookingPayload = {
      booking_from_date: fromDate,
      booking_to_date: toDate,
      booking_full_name: fullName.trim(),
      booking_mobile_no: mobile.trim(),
      booking_email_id: email.trim(),
      booking_address: address.trim(),
      booking_function_id: functionId,
      booking_hall_ids: hallIds,
      booking_amount: amountNumber,
      booking_status: status,
      times: payloadTimes,
    };

    setFormError('');
    setSaving(true);
    try {
      if (isEdit) await updateBooking(bookingId, payload);
      else await createBooking(payload);
      notify(isEdit ? 'Booking updated successfully.' : 'Booking created successfully.', 'success');
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.errors) {
        const mapped: Record<string, string> = {};
        Object.entries(err.errors).forEach(([key, value]) => {
          const first = Array.isArray(value) ? value[0] : value;
          if (first) mapped[key] = String(first);
        });
        if (Object.keys(mapped).length) setFieldErrors(prev => ({ ...prev, ...mapped }));
      }
      setFormError(errorMessage(err, 'We could not save the booking. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const missingFunction = Boolean(
    functionId && !activeFunctions.some(item => String(item.id) === String(functionId)),
  );
  const missingFunctionLabel = useMemo(() => {
    const found = allFunctions.find(item => String(item.id) === String(functionId));
    return found?.functions || (functionId ? 'Function #' + functionId : '');
  }, [allFunctions, functionId]);
  const missingHallIds = hallIds.filter(id => !activeHalls.some(item => String(item.id) === id));
  const hallLabelFor = (id: string) => allHalls.find(item => String(item.id) === id)?.hall || 'Hall #' + id;

  const busy = saving || deletingTime;
  const handleClose = () => {
    if (!busy) onClose();
  };

  return (
    <>
      <Modal
        title={isEdit ? 'Edit booking' : 'New booking'}
        eyebrow="Guest reservation"
        subtitle={isEdit ? 'Update guest details, schedule, spaces and payment status.' : 'Capture the guest, event date, function, halls and amount.'}
        size="lg"
        onClose={handleClose}
      >
        {initialLoading ? (
          <div className={styles.modalBody}>
            <LoadingState label="Loading booking…" />
          </div>
        ) : loadError ? (
          <div className={styles.modalBody}>
            <EmptyState
              icon={<AlertTriangle size={24} />}
              title="Booking unavailable"
              message={loadError}
              action={<button type="button" className={styles.btnSoft} onClick={onClose}>Close</button>}
            />
          </div>
        ) : (
          <form className={styles.bookingForm} onSubmit={handleSubmit} noValidate>
            <div className={styles.modalBody}>
              {formError && (
                <div className={styles.formError} role="alert">
                  <AlertTriangle size={17} aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <section className={styles.formSection}>
                <div className={styles.formSectionHead}>
                  <h3 className={styles.formSectionTitle}>Guest details</h3>
                  <p className={styles.formSectionSub}>Who is celebrating with us?</p>
                </div>
                <div className={styles.formGridTwo}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Full name <em>*</em></span>
                    <input
                      className={clsx(styles.input, fieldErrors.booking_full_name && styles.inputError)}
                      type="text"
                      value={fullName}
                      onChange={event => { setFullName(event.target.value); clearFieldError('booking_full_name'); }}
                      placeholder="e.g. Ananya Sharma"
                      autoComplete="off"
                      disabled={busy}
                      aria-invalid={fieldErrors.booking_full_name ? true : undefined}
                    />
                    {fieldErrors.booking_full_name && <span className={styles.fieldError}>{fieldErrors.booking_full_name}</span>}
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Mobile number <em>*</em></span>
                    <input
                      className={clsx(styles.input, fieldErrors.booking_mobile_no && styles.inputError)}
                      type="tel"
                      value={mobile}
                      onChange={event => { setMobile(event.target.value); clearFieldError('booking_mobile_no'); }}
                      placeholder="e.g. 98765 43210"
                      autoComplete="off"
                      disabled={busy}
                      aria-invalid={fieldErrors.booking_mobile_no ? true : undefined}
                    />
                    {fieldErrors.booking_mobile_no && <span className={styles.fieldError}>{fieldErrors.booking_mobile_no}</span>}
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Email address <small>Optional</small></span>
                    <input
                      className={clsx(styles.input, fieldErrors.booking_email_id && styles.inputError)}
                      type="email"
                      value={email}
                      onChange={event => { setEmail(event.target.value); clearFieldError('booking_email_id'); }}
                      placeholder="guest@example.com"
                      autoComplete="off"
                      disabled={busy}
                      aria-invalid={fieldErrors.booking_email_id ? true : undefined}
                    />
                    {fieldErrors.booking_email_id && <span className={styles.fieldError}>{fieldErrors.booking_email_id}</span>}
                  </label>

                  <label className={clsx(styles.field, styles.fieldFull)}>
                    <span className={styles.fieldLabel}>Address <small>Optional</small></span>
                    <textarea
                      className={clsx(styles.textarea, fieldErrors.booking_address && styles.inputError)}
                      rows={2}
                      value={address}
                      onChange={event => { setAddress(event.target.value); clearFieldError('booking_address'); }}
                      placeholder="Guest’s address, if shared"
                      disabled={busy}
                      aria-invalid={fieldErrors.booking_address ? true : undefined}
                    />
                    {fieldErrors.booking_address && <span className={styles.fieldError}>{fieldErrors.booking_address}</span>}
                  </label>
                </div>
              </section>

              <section className={styles.formSection}>
                <div className={styles.formSectionHead}>
                  <h3 className={styles.formSectionTitle}>Event &amp; payment</h3>
                  <p className={styles.formSectionSub}>Dates, occasion, spaces and the agreed amount.</p>
                </div>
                <div className={styles.formGridTwo}>
                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>From date <em>*</em></span>
                    <input
                      className={clsx(styles.input, fieldErrors.booking_from_date && styles.inputError)}
                      type="date"
                      value={fromDate}
                      onChange={event => { setFromDate(event.target.value); clearFieldError('booking_from_date'); clearFieldError('booking_to_date'); }}
                      disabled={busy}
                      aria-invalid={fieldErrors.booking_from_date ? true : undefined}
                    />
                    {fieldErrors.booking_from_date && <span className={styles.fieldError}>{fieldErrors.booking_from_date}</span>}
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>To date <small>Optional</small></span>
                    <input
                      className={clsx(styles.input, fieldErrors.booking_to_date && styles.inputError)}
                      type="date"
                      value={toDate}
                      min={fromDate || undefined}
                      onChange={event => { setToDate(event.target.value); clearFieldError('booking_to_date'); }}
                      disabled={busy}
                      aria-invalid={fieldErrors.booking_to_date ? true : undefined}
                    />
                    {fieldErrors.booking_to_date
                      ? <span className={styles.fieldError}>{fieldErrors.booking_to_date}</span>
                      : <span className={styles.fieldHint}>Leave blank for a single-day event.</span>}
                  </label>

                  <label className={clsx(styles.field, styles.fieldFull)}>
                    <span className={styles.fieldLabel}>Function <em>*</em></span>
                    <select
                      className={clsx(styles.select, fieldErrors.booking_function_id && styles.inputError)}
                      value={functionId}
                      onChange={event => { setFunctionId(event.target.value); clearFieldError('booking_function_id'); }}
                      disabled={busy || activeFunctions.length === 0}
                      aria-invalid={fieldErrors.booking_function_id ? true : undefined}
                    >
                      <option value="">{activeFunctions.length ? 'Select a function' : 'No active functions available'}</option>
                      {missingFunction && functionId && (
                        <option value={functionId}>{missingFunctionLabel} (inactive)</option>
                      )}
                      {activeFunctions.map(item => <option key={item.id} value={String(item.id)}>{item.functions}</option>)}
                    </select>
                    {fieldErrors.booking_function_id && <span className={styles.fieldError}>{fieldErrors.booking_function_id}</span>}
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Booking amount <em>*</em></span>
                    <span className={styles.moneyInput}>
                      <span aria-hidden="true">₹</span>
                      <input
                        className={clsx(styles.input, fieldErrors.booking_amount && styles.inputError)}
                        type="number"
                        min={0}
                        step={1}
                        inputMode="decimal"
                        value={amount}
                        onChange={event => { setAmount(event.target.value); clearFieldError('booking_amount'); }}
                        placeholder="0"
                        disabled={busy}
                        aria-invalid={fieldErrors.booking_amount ? true : undefined}
                      />
                    </span>
                    {fieldErrors.booking_amount && <span className={styles.fieldError}>{fieldErrors.booking_amount}</span>}
                  </label>

                  <label className={styles.field}>
                    <span className={styles.fieldLabel}>Booking status</span>
                    <select
                      className={styles.select}
                      value={status}
                      onChange={event => setStatus(event.target.value)}
                      disabled={busy}
                    >
                      {BOOKING_STATUSES.map(option => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </label>
                </div>

                <div className={styles.hallPicker}>
                  <div className={styles.hallPickerHead}>
                    <span className={styles.fieldLabel}>Halls <small>Select one or more active spaces</small></span>
                    {hallIds.length > 0 && <span className={styles.hallPickerCount}>{hallIds.length} selected</span>}
                  </div>
                  {activeHalls.length === 0 && missingHallIds.length === 0 ? (
                    <p className={styles.fieldHint}>No active halls are available right now.</p>
                  ) : (
                    <div className={styles.hallPickerGrid} role="group" aria-label="Select halls">
                      {activeHalls.map(hall => {
                        const id = String(hall.id);
                        const selected = hallIds.includes(id);
                        return (
                          <button
                            key={id}
                            type="button"
                            className={clsx(styles.hallOption, selected && styles.hallOptionSelected)}
                            onClick={() => toggleHall(id)}
                            aria-pressed={selected}
                            disabled={busy}
                          >
                            <span className={styles.hallOptionCheck} aria-hidden="true">{selected ? '✓' : ''}</span>
                            <span>{hall.hall}</span>
                          </button>
                        );
                      })}
                      {missingHallIds.map(id => {
                        const selected = hallIds.includes(id);
                        return (
                          <button
                            key={'inactive-' + id}
                            type="button"
                            className={clsx(styles.hallOption, styles.hallOptionInactive, selected && styles.hallOptionSelected)}
                            onClick={() => toggleHall(id)}
                            aria-pressed={selected}
                            disabled={busy}
                          >
                            <span className={styles.hallOptionCheck} aria-hidden="true">{selected ? '✓' : ''}</span>
                            <span>{hallLabelFor(id)} <small>(inactive)</small></span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {fieldErrors.booking_hall_ids && <span className={styles.fieldError}>{fieldErrors.booking_hall_ids}</span>}
                </div>
              </section>

              <section className={styles.formSection}>
                <div className={styles.formSectionHeadRow}>
                  <div className={styles.formSectionHead}>
                    <h3 className={styles.formSectionTitle}>Time slots <small>Optional</small></h3>
                    <p className={styles.formSectionSub}>Add one or more time ranges for the event day.</p>
                  </div>
                  <button type="button" className={styles.btnSoftSm} onClick={addTimeRow} disabled={busy}>
                    <Plus size={14} aria-hidden="true" /> Add time slot
                  </button>
                </div>

                {times.length === 0 ? (
                  <div className={styles.timeEmpty}>
                    <Clock3 size={17} aria-hidden="true" />
                    <p>No time slots added yet. You can add them now or later.</p>
                  </div>
                ) : (
                  <div className={styles.timeRows}>
                    {times.map((time, index) => {
                      const error = fieldErrors['time:' + time.key];
                      return (
                        <div key={time.key} className={styles.timeRowBlock}>
                          <div className={styles.timeRow}>
                            <label className={styles.field}>
                              <span className={styles.fieldLabel}>From <small>Slot {index + 1}</small></span>
                              <input
                                className={clsx(styles.input, error && styles.inputError)}
                                type="time"
                                value={time.from}
                                onChange={event => updateTimeRow(time.key, { from: event.target.value })}
                                disabled={busy}
                              />
                            </label>
                            <span className={styles.timeDash} aria-hidden="true">to</span>
                            <label className={styles.field}>
                              <span className={styles.fieldLabel}>To</span>
                              <input
                                className={clsx(styles.input, error && styles.inputError)}
                                type="time"
                                value={time.to}
                                onChange={event => updateTimeRow(time.key, { to: event.target.value })}
                                disabled={busy}
                              />
                            </label>
                            <button
                              type="button"
                              className={styles.timeRemove}
                              onClick={() => removeTimeRow(time)}
                              disabled={busy}
                              aria-label={'Remove time slot ' + (index + 1)}
                              title="Remove time slot"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                          {error && <span className={styles.fieldError}>{error}</span>}
                        </div>
                      );
                    })}
                  </div>
                )}
                {fieldErrors.booking_times && <span className={styles.fieldError}>{fieldErrors.booking_times}</span>}
              </section>
            </div>

            <div className={styles.modalFooter}>
              <p className={styles.modalFootNote}>
                {isEdit ? 'Changes are applied to this booking only.' : 'You can edit these details any time after saving.'}
              </p>
              <div className={styles.modalFootActions}>
                <button type="button" className={styles.btnGhost} onClick={handleClose} disabled={busy}>
                  Cancel
                </button>
                <button type="submit" className={styles.btnPrimary} disabled={busy}>
                  {saving && <Spinner size={16} />}
                  {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create booking'}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={pendingDeleteTime !== null}
        title="Remove this time slot?"
        message="This saved time slot will be removed from the booking right away. Other details are unchanged until you save."
        confirmLabel="Remove slot"
        busy={deletingTime}
        onConfirm={() => void confirmDeleteSavedTime()}
        onClose={() => { if (!deletingTime) setPendingDeleteTime(null); }}
      />
    </>
  );
}

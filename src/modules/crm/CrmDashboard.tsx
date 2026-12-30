import { useCallback, useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  IndianRupee,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  BOOKING_STATUSES,
  getDashboardSummary,
  getAllBookings,
  getFunctionsPage,
  getHallsPage,
  pickNumber,
  type Booking,
  type FunctionItem,
  type Hall,
} from './crmApi';
import {
  bookingStatusTone,
  canonicalBookingStatus,
  formatCompactMoney,
  formatDate,
  formatMoney,
  initials,
  todayISO,
  type BookingStatusKey,
} from './crmUtils';
import { Badge, EmptyState, Spinner } from './crmUi';
import type { CrmNavigate } from './crmNav';
import styles from './Crm.module.css';

const STATUS_COLORS: Record<BookingStatusKey, string> = {
  Pending: '#d8a13f',
  Confirmed: '#1f5a44',
  Cancel: '#c46d58',
  Finish: '#6f8f83',
};

type FailedState = { bookings: boolean; halls: boolean; functions: boolean };

function monthKey(value: string): string {
  return value ? value.slice(0, 7) : '';
}

function lastSixMonths() {
  const today = todayISO();
  const [year, month] = today.split('-').map(Number);
  const base = new Date(Date.UTC(year, (month || 1) - 1, 1));
  return Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() - (5 - index), 1));
    return {
      key: date.toISOString().slice(0, 7),
      label: date.toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' }),
    };
  });
}

function dateTile(value: string): { day: string; month: string } {
  const date = new Date((value || '') + 'T00:00:00');
  if (Number.isNaN(date.getTime())) return { day: '—', month: '' };
  return {
    day: new Intl.DateTimeFormat('en-IN', { day: '2-digit' }).format(date),
    month: new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(date),
  };
}

function DashboardSkeleton() {
  return (
    <div className={styles.dashSkeleton} aria-hidden="true">
      <div className={styles.skeletonStats}>
        {Array.from({ length: 4 }, (_, index) => <div key={index} className={clsx(styles.skeleton, styles.skeletonStat)} />)}
      </div>
      <div className={styles.dashRowWide}>
        <div className={clsx(styles.skeleton, styles.skeletonChart)} />
        <div className={clsx(styles.skeleton, styles.skeletonDonut)} />
      </div>
      <div className={styles.dashRowWide}>
        <div className={clsx(styles.skeleton, styles.skeletonTable)} />
        <div className={clsx(styles.skeleton, styles.skeletonList)} />
      </div>
    </div>
  );
}

export default function CrmDashboard({
  navigate,
  onNewBooking,
}: {
  navigate: CrmNavigate;
  onNewBooking: () => void;
}) {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [halls, setHalls] = useState<Hall[]>([]);
  const [functions, setFunctions] = useState<FunctionItem[]>([]);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [failed, setFailed] = useState<FailedState>({ bookings: false, halls: false, functions: false });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadedOnce, setLoadedOnce] = useState(false);

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    else setRefreshing(true);
    const [bookingRes, hallRes, functionRes, summaryRes] = await Promise.allSettled([
      getAllBookings(true),
      getHallsPage({ perPage: 100 }),
      getFunctionsPage({ perPage: 100 }),
      getDashboardSummary(),
    ]);
    const nextFailed: FailedState = {
      bookings: bookingRes.status === 'rejected',
      halls: hallRes.status === 'rejected',
      functions: functionRes.status === 'rejected',
    };
    if (bookingRes.status === 'fulfilled') setBookings(bookingRes.value);
    if (hallRes.status === 'fulfilled') setHalls(hallRes.value.items);
    if (functionRes.status === 'fulfilled') setFunctions(functionRes.value.items);
    setSummary(summaryRes.status === 'fulfilled' ? summaryRes.value : null);
    setFailed(nextFailed);
    setLoading(false);
    setRefreshing(false);
    setLoadedOnce(true);
  }, []);

  useEffect(() => {
    void load(true);
  }, [load]);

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
  const hallNames = useCallback(
    (ids: string[]) => ids.map(id => hallMap.get(String(id)) || 'Hall #' + id),
    [hallMap],
  );

  const stats = useMemo(() => {
    const counts: Record<BookingStatusKey, number> = { Pending: 0, Confirmed: 0, Cancel: 0, Finish: 0 };
    let value = 0;
    for (const booking of bookings) {
      counts[canonicalBookingStatus(booking.booking_status)] += 1;
      value += Number.isFinite(booking.booking_amount) ? booking.booking_amount : 0;
    }
    return { counts, value };
  }, [bookings]);

  const monthly = useMemo(() => {
    const months = lastSixMonths();
    return months.map(month => {
      const rows = bookings.filter(booking => monthKey(booking.booking_from_date || booking.created_at) === month.key);
      return {
        ...month,
        count: rows.length,
        value: rows.reduce((sum, booking) => sum + booking.booking_amount, 0),
        current: month.key === months[months.length - 1].key,
      };
    });
  }, [bookings]);

  const recent = useMemo(() => bookings.slice(0, 5), [bookings]);
  const upcoming = useMemo(() => {
    const today = todayISO();
    return bookings
      .filter(booking => {
        const status = canonicalBookingStatus(booking.booking_status);
        return booking.booking_from_date >= today && (status === 'Pending' || status === 'Confirmed');
      })
      .sort((a, b) => a.booking_from_date.localeCompare(b.booking_from_date) || a.id - b.id)
      .slice(0, 4);
  }, [bookings]);

  const totalBookings = failed.bookings && loadedOnce
    ? pickNumber(summary, ['total_bookings', 'totalBookings', 'bookings_count', 'bookings']) ?? 0
    : bookings.length;
  const totalValue = failed.bookings && loadedOnce
    ? pickNumber(summary, ['total_booking_amount', 'total_booking_value', 'total_revenue', 'total_amount', 'revenue']) ?? 0
    : stats.value;
  const confirmedCount = stats.counts.Confirmed;
  const pendingCount = stats.counts.Pending;
  const thisMonthCount = monthly[monthly.length - 1]?.count ?? 0;
  const confirmedShare = totalBookings ? Math.round((confirmedCount / Math.max(bookings.length, 1)) * 100) : 0;

  const statusTotal = BOOKING_STATUSES.reduce((sum, status) => sum + stats.counts[status], 0);
  let cursor = 0;
  const donutStops = BOOKING_STATUSES.flatMap(status => {
    const count = stats.counts[status];
    if (!count || !statusTotal) return [];
    const start = cursor;
    cursor += (count / statusTotal) * 100;
    return [STATUS_COLORS[status] + ' ' + start.toFixed(2) + '% ' + cursor.toFixed(2) + '%'];
  });
  const donutBackground = donutStops.length ? 'conic-gradient(' + donutStops.join(', ') + ')' : '#e8ece6';

  const maxMonthCount = Math.max(1, ...monthly.map(month => month.count));
  const activeHalls = halls.filter(hall => String(hall.hall_status).toLowerCase() === 'active').length;
  const activeFunctions = functions.filter(fn => String(fn.functions_status).toLowerCase() === 'active').length;
  const failedCount = Number(failed.bookings) + Number(failed.halls) + Number(failed.functions);
  const allCoreFailed = failed.bookings && failed.halls && failed.functions;

  const statsCards = [
    {
      key: 'total',
      label: 'Total bookings',
      value: String(totalBookings),
      hint: thisMonthCount + ' this month',
      icon: CalendarDays,
      variant: 'forest' as const,
    },
    {
      key: 'confirmed',
      label: 'Confirmed bookings',
      value: String(confirmedCount),
      hint: totalBookings ? confirmedShare + '% of all bookings' : 'No bookings yet',
      icon: CheckCircle2,
      variant: 'light' as const,
    },
    {
      key: 'pending',
      label: 'Pending follow-ups',
      value: String(pendingCount),
      hint: pendingCount ? 'Awaiting confirmation' : 'All caught up',
      icon: Clock3,
      variant: 'light' as const,
    },
    {
      key: 'value',
      label: 'Booking value',
      value: formatCompactMoney(totalValue),
      hint: totalValue ? formatMoney(totalValue) + ' total' : 'Across all bookings',
      icon: IndianRupee,
      variant: 'light' as const,
    },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div>
          <p className={styles.pageEyebrow}>Overview</p>
          <h1 className={styles.pageTitle}>Dashboard</h1>
          <p className={styles.pageSubtitle}>
            A live view of bookings, revenue and upcoming celebrations at Aarambika.
          </p>
        </div>
        <div className={styles.pageActions}>
          <button
            type="button"
            className={styles.btnSoft}
            onClick={() => void load(false)}
            disabled={refreshing || loading}
          >
            {refreshing ? <Spinner size={16} /> : <RefreshCw size={16} aria-hidden="true" />}
            {refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
          <button type="button" className={styles.btnPrimary} onClick={onNewBooking}>
            <Plus size={17} aria-hidden="true" /> New booking
          </button>
        </div>
      </header>

      {loading ? <DashboardSkeleton /> : allCoreFailed ? (
        <div className={clsx(styles.card, styles.dashError)}>
          <EmptyState
            icon={<AlertTriangle size={24} />}
            title="We couldn't load the dashboard"
            message="The live booking data could not be reached. Check your connection or sign in again, then retry."
            action={
              <button type="button" className={styles.btnPrimary} onClick={() => void load(true)}>
                <RefreshCw size={16} aria-hidden="true" /> Try again
              </button>
            }
          />
        </div>
      ) : (
        <>
          {failedCount > 0 && (
            <div className={styles.noticeWarning} role="status">
              <AlertTriangle size={17} aria-hidden="true" />
              <span>
                Some live data could not be loaded ({[failed.bookings && 'bookings', failed.halls && 'halls', failed.functions && 'functions'].filter(Boolean).join(', ')}).
                The figures below may be incomplete.
              </span>
              <button type="button" className={styles.noticeAction} onClick={() => void load(false)} disabled={refreshing}>
                Retry
              </button>
            </div>
          )}

          <section className={styles.statGrid} aria-label="Booking summary">
            {statsCards.map(card => {
              const Icon = card.icon;
              return (
                <article key={card.key} className={clsx(styles.statCard, card.variant === 'forest' && styles.statCardForest)}>
                  <div className={styles.statTop}>
                    <span className={styles.statLabel}>{card.label}</span>
                    <span className={styles.statIcon}><Icon size={19} aria-hidden="true" /></span>
                  </div>
                  <p className={styles.statValue} title={card.key === 'value' ? formatMoney(totalValue) : undefined}>{card.value}</p>
                  <p className={styles.statHint}>
                    <span className={styles.statHintMark} aria-hidden="true" />
                    {card.hint}
                  </p>
                </article>
              );
            })}
          </section>

          <section className={styles.dashRowWide}>
            <article className={clsx(styles.card, styles.chartCard)}>
              <header className={styles.cardHead}>
                <div>
                  <p className={styles.cardEyebrow}>Booking momentum</p>
                  <h2 className={styles.cardTitle}>Last six months</h2>
                </div>
                <span className={styles.cardPill}>{thisMonthCount} this month</span>
              </header>

              {bookings.length === 0 ? (
                <div className={styles.chartEmpty}>
                  <p>No bookings yet. Once bookings arrive, monthly momentum will appear here.</p>
                </div>
              ) : (
                <>
                  <div
                    className={styles.barChart}
                    role="img"
                    aria-label={'Bookings per month: ' + monthly.map(month => month.label + ' ' + month.count).join(', ')}
                  >
                    {monthly.map(month => {
                      const height = month.count ? Math.max(10, Math.round((month.count / maxMonthCount) * 100)) : 0;
                      return (
                        <div key={month.key} className={styles.barCol}>
                          <div className={styles.barTrack}>
                            <span className={clsx(styles.barValue, month.current && styles.barValueActive)}>{month.count}</span>
                            <div
                              className={clsx(styles.bar, month.current && styles.barActive)}
                              style={{ height: height + '%' }}
                              title={month.label + ': ' + month.count + ' bookings · ' + formatMoney(month.value)}
                            />
                          </div>
                          <span className={clsx(styles.barLabel, month.current && styles.barLabelActive)}>{month.label}</span>
                        </div>
                      );
                    })}
                  </div>
                  <footer className={styles.chartFoot}>
                    <span><i className={clsx(styles.legendDot, styles.legendDotCurrent)} aria-hidden="true" /> Bookings by event month</span>
                    <span><strong>{formatMoney(totalValue)}</strong> total booking value</span>
                  </footer>
                </>
              )}
            </article>

            <article className={clsx(styles.card, styles.donutCard)}>
              <header className={styles.cardHead}>
                <div>
                  <p className={styles.cardEyebrow}>Booking status</p>
                  <h2 className={styles.cardTitle}>Where things stand</h2>
                </div>
              </header>

              <div className={styles.donutLayout}>
                <div
                  className={styles.donut}
                  style={{ background: donutBackground }}
                  role="img"
                  aria-label={'Booking statuses: ' + BOOKING_STATUSES.map(status => status + ' ' + stats.counts[status]).join(', ')}
                >
                  <div className={styles.donutHole}>
                    <strong>{statusTotal}</strong>
                    <span>bookings</span>
                  </div>
                </div>
                <ul className={styles.donutLegend}>
                  {BOOKING_STATUSES.map(status => {
                    const count = stats.counts[status];
                    const share = statusTotal ? Math.round((count / statusTotal) * 100) : 0;
                    return (
                      <li key={status}>
                        <span className={styles.donutLegendLabel}>
                          <i style={{ background: STATUS_COLORS[status] }} aria-hidden="true" />
                          {status}
                        </span>
                        <span className={styles.donutLegendValue}>{count}<small>{share}%</small></span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </article>
          </section>

          <section className={styles.dashRowWide}>
            <article className={clsx(styles.card, styles.tableCard)}>
              <header className={styles.cardHead}>
                <div>
                  <p className={styles.cardEyebrow}>Latest activity</p>
                  <h2 className={styles.cardTitle}>Recent bookings</h2>
                </div>
                <button type="button" className={styles.textLink} onClick={() => navigate('/crm/bookings')}>
                  View all <ArrowUpRight size={15} aria-hidden="true" />
                </button>
              </header>

              {failed.bookings && recent.length === 0 ? (
                <div className={styles.dashEmpty}>
                  <p>Bookings could not be loaded right now.</p>
                  <button type="button" className={styles.textLink} onClick={() => void load(false)}>Retry</button>
                </div>
              ) : recent.length === 0 ? (
                <div className={styles.dashEmpty}>
                  <span className={styles.dashEmptyIcon}><CalendarDays size={22} /></span>
                  <p>No bookings yet. Create the first booking to see it here.</p>
                  <button type="button" className={styles.btnSoft} onClick={onNewBooking}>
                    <Plus size={16} aria-hidden="true" /> New booking
                  </button>
                </div>
              ) : (
                <div className={styles.tableScroll}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Guest</th>
                        <th>Function</th>
                        <th>Event date</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map(booking => (
                        <tr key={booking.id}>
                          <td>
                            <div className={styles.personCell}>
                              <span className={styles.personAvatar} aria-hidden="true">{initials(booking.booking_full_name)}</span>
                              <span>
                                <strong>{booking.booking_full_name || 'Unnamed guest'}</strong>
                                <small>{booking.booking_mobile_no || 'No mobile number'}</small>
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className={styles.cellStrong}>{functionName(booking.booking_function_id)}</span>
                            <small className={styles.cellSub}>{hallNames(booking.booking_hall_ids).slice(0, 2).join(', ') || 'No halls selected'}</small>
                          </td>
                          <td>{formatDate(booking.booking_from_date)}</td>
                          <td className={styles.cellAmount}>{formatMoney(booking.booking_amount)}</td>
                          <td><Badge tone={bookingStatusTone(booking.booking_status)}>{canonicalBookingStatus(booking.booking_status)}</Badge></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>

            <article className={clsx(styles.card, styles.upcomingCard)}>
              <header className={styles.cardHead}>
                <div>
                  <p className={styles.cardEyebrow}>On the calendar</p>
                  <h2 className={styles.cardTitle}>Upcoming events</h2>
                </div>
                {upcoming.length > 0 && <span className={styles.cardPill}>{upcoming.length}</span>}
              </header>

              {upcoming.length === 0 ? (
                <div className={styles.dashEmpty}>
                  <span className={styles.dashEmptyIcon}><CalendarDays size={22} /></span>
                  <p>No upcoming confirmed or pending events on the calendar.</p>
                </div>
              ) : (
                <ul className={styles.upcomingList}>
                  {upcoming.map(booking => {
                    const tile = dateTile(booking.booking_from_date);
                    return (
                      <li key={booking.id} className={styles.upcomingItem}>
                        <span className={styles.dateTile} aria-hidden="true">
                          <strong>{tile.day}</strong>
                          <small>{tile.month}</small>
                        </span>
                        <span className={styles.upcomingCopy}>
                          <strong>{booking.booking_full_name || 'Unnamed guest'}</strong>
                          <small>{functionName(booking.booking_function_id)}</small>
                          <small>{hallNames(booking.booking_hall_ids).slice(0, 2).join(', ') || 'Venue to be confirmed'}</small>
                        </span>
                        <Badge tone={bookingStatusTone(booking.booking_status)} dot={false}>
                          {canonicalBookingStatus(booking.booking_status)}
                        </Badge>
                      </li>
                    );
                  })}
                </ul>
              )}

              <footer className={styles.venuePulse}>
                <div>
                  <span className={styles.venuePulseIcon}><Building2 size={16} aria-hidden="true" /></span>
                  <span><strong>{failed.halls ? '—' : activeHalls}</strong><small>Active halls</small></span>
                </div>
                <div>
                  <span className={styles.venuePulseIcon}><Sparkles size={16} aria-hidden="true" /></span>
                  <span><strong>{failed.functions ? '—' : activeFunctions}</strong><small>Active functions</small></span>
                </div>
              </footer>
            </article>
          </section>
        </>
      )}
    </div>
  );
}

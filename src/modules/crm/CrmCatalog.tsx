import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import clsx from 'clsx';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  ImagePlus,
  Images,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  noImageUrl,
  resolveImageUrl,
  type FunctionImage,
  type FunctionItem,
  type Hall,
  type HallImage,
  type PaginationMeta,
} from '../../lib/api';
import {
  createFunctionItem,
  createHall,
  deleteFunctionImage,
  deleteHallImage,
  getFunctionItem,
  getFunctionsPage,
  getHall,
  getHallsPage,
  setFunctionStatus,
  setHallStatus,
  updateFunctionItem,
  updateHall,
  type CatalogImagePayload,
  type CatalogKind,
  type CatalogPayload,
} from './crmApi';
import { activeStatusTone, errorMessage } from './crmUtils';
import {
  Badge,
  ConfirmDialog,
  EmptyState,
  LoadingState,
  Modal,
  Pagination,
  Spinner,
  useToast,
} from './crmUi';
import styles from './Crm.module.css';

/* -------------------------------------------------------------------------- */
/* Helpers + copy                                                              */
/* -------------------------------------------------------------------------- */

const CATALOG_CONFIG = {
  hall: {
    singular: 'Hall',
    plural: 'Halls',
    eyebrow: 'Venue spaces',
    title: 'Halls',
    subtitle: 'Manage the spaces guests can book, with their photos, order and availability.',
    searchPlaceholder: 'Search halls by name…',
    nameLabel: 'Hall name',
    namePlaceholder: 'e.g. Grand Convention Hall',
    emptyTitle: 'No halls found',
    emptyMessage: 'Try a different search, or add a new hall to the venue.',
    addLabel: 'Add hall',
    modalCreateTitle: 'Add a new hall',
    modalEditTitle: 'Edit hall',
    modalSubtitle: 'Name the space, set its availability and curate the photo gallery.',
    imageLabel: 'Hall photos',
    imageEmpty: 'No photos yet. Add a few images so guests can see this space.',
    imageKind: 'Hall',
    totalLabel: 'Total halls',
    entityIcon: Building2,
  },
  function: {
    singular: 'Function',
    plural: 'Functions',
    eyebrow: 'Celebrations',
    title: 'Functions',
    subtitle: 'Manage the occasions the venue hosts, with their photos, order and availability.',
    searchPlaceholder: 'Search functions by name…',
    nameLabel: 'Function name',
    namePlaceholder: 'e.g. Wedding Reception',
    emptyTitle: 'No functions found',
    emptyMessage: 'Try a different search, or add a new function to the venue.',
    addLabel: 'Add function',
    modalCreateTitle: 'Add a new function',
    modalEditTitle: 'Edit function',
    modalSubtitle: 'Name the occasion, set its availability and curate the photo gallery.',
    imageLabel: 'Function photos',
    imageEmpty: 'No photos yet. Add a few images so guests can see this occasion.',
    imageKind: 'Function',
    totalLabel: 'Total functions',
    entityIcon: Sparkles,
  },
} as const;

type CatalogItem = Hall | FunctionItem;
type CatalogImage = HallImage | FunctionImage;

function itemName(kind: CatalogKind, item: CatalogItem): string {
  return kind === 'hall' ? (item as Hall).hall : (item as FunctionItem).functions;
}

function itemStatus(kind: CatalogKind, item: CatalogItem): string {
  return kind === 'hall' ? (item as Hall).hall_status : (item as FunctionItem).functions_status;
}

function itemImages(item: CatalogItem): CatalogImage[] {
  return (item.images ?? []) as CatalogImage[];
}

function imageName(kind: CatalogKind, image: CatalogImage): string {
  return kind === 'hall' ? (image as HallImage).hall_images : (image as FunctionImage).functions_images;
}

function imageSort(kind: CatalogKind, image: CatalogImage): number {
  return Number(
    kind === 'hall'
      ? (image as HallImage).hall_images_sort_order
      : (image as FunctionImage).functions_images_sort_order,
  ) || 0;
}

function imageStatusOf(kind: CatalogKind, image: CatalogImage): string {
  return String(
    (kind === 'hall'
      ? (image as HallImage).hall_images_status
      : (image as FunctionImage).functions_images_status) || 'Active',
  );
}

function coverOf(kind: CatalogKind, item: CatalogItem): string {
  const images = [...itemImages(item)].sort((a, b) => imageSort(kind, a) - imageSort(kind, b));
  const preferred = images.find(image => imageStatusOf(kind, image).toLowerCase() !== 'inactive') || images[0];
  return preferred ? resolveImageUrl(imageName(kind, preferred), CATALOG_CONFIG[kind].imageKind, '') : '';
}

function CatalogThumb({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <img
      className={className}
      src={!src || failed ? noImageUrl() : src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

const EMPTY_PAGINATION: PaginationMeta = {
  currentPage: 1,
  lastPage: 1,
  perPage: 10,
  total: 0,
  from: null,
  to: null,
};

/* -------------------------------------------------------------------------- */
/* Catalog page                                                                */
/* -------------------------------------------------------------------------- */

type ModalState = { itemId: number | 'new' } | null;

export default function CrmCatalog({ kind }: { kind: CatalogKind }) {
  const config = CATALOG_CONFIG[kind];
  const { notify } = useToast();
  const EntityIcon = config.entityIcon;

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta>(EMPTY_PAGINATION);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [refreshToken, setRefreshToken] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<ModalState>(null);
  const [statusBusyId, setStatusBusyId] = useState<number | null>(null);

  useEffect(() => {
    setItems([]);
    setPagination(EMPTY_PAGINATION);
    setPage(1);
    setSearchInput('');
    setQuery('');
    setError('');
    setModal(null);
    setRefreshToken(token => token + 1);
  }, [kind]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const request = kind === 'hall'
      ? getHallsPage({ page, search: query, perPage: 10 })
      : getFunctionsPage({ page, search: query, perPage: 10 });
    request
      .then(result => {
        if (!active) return;
        setItems(result.items);
        setPagination(result.pagination);
      })
      .catch(err => {
        if (!active) return;
        setError(errorMessage(err, 'We could not load ' + config.plural.toLowerCase() + ' right now.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kind, page, query, refreshToken, config.plural]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = searchInput.trim();
    if (page !== 1) setPage(1);
    if (next === query) setRefreshToken(token => token + 1);
    else setQuery(next);
  };

  const clearSearch = () => {
    setSearchInput('');
    if (query) {
      setPage(1);
      setQuery('');
    }
  };

  const handleSaved = () => {
    setModal(null);
    if (page !== 1) setPage(1);
    setRefreshToken(token => token + 1);
  };

  const toggleStatus = async (item: CatalogItem) => {
    if (statusBusyId !== null) return;
    const current = itemStatus(kind, item);
    const next = current.toLowerCase() === 'active' ? 'Inactive' : 'Active';
    setStatusBusyId(item.id);
    try {
      if (kind === 'hall') await setHallStatus(item.id, next);
      else await setFunctionStatus(item.id, next);
      setItems(prev => prev.map(row => {
        if (row.id !== item.id) return row;
        return kind === 'hall'
          ? ({ ...(row as Hall), hall_status: next } as CatalogItem)
          : ({ ...(row as FunctionItem), functions_status: next } as CatalogItem);
      }));
      notify(itemName(kind, item) + ' is now ' + next.toLowerCase() + '.', 'success');
    } catch (err) {
      notify(errorMessage(err, 'Could not update the status. Please try again.'), 'error');
    } finally {
      setStatusBusyId(null);
    }
  };

  const pageActive = useMemo(
    () => items.filter(item => itemStatus(kind, item).toLowerCase() === 'active').length,
    [items, kind],
  );
  const pageInactive = items.length - pageActive;
  const pagePhotos = useMemo(
    () => items.reduce((sum, item) => sum + itemImages(item).length, 0),
    [items],
  );

  return (
    <div className={styles.page}>
      <header className={styles.pageHead}>
        <div>
          <p className={styles.pageEyebrow}>{config.eyebrow}</p>
          <h1 className={styles.pageTitle}>{config.title}</h1>
          <p className={styles.pageSubtitle}>{config.subtitle}</p>
        </div>
        <div className={styles.pageActions}>
          <button
            type="button"
            className={styles.btnSoft}
            onClick={() => setRefreshToken(token => token + 1)}
            disabled={loading}
          >
            {loading ? <Spinner size={16} /> : <RefreshCw size={16} aria-hidden="true" />}
            Refresh
          </button>
          <button type="button" className={styles.btnPrimary} onClick={() => setModal({ itemId: 'new' })}>
            <Plus size={17} aria-hidden="true" /> {config.addLabel}
          </button>
        </div>
      </header>

      <section className={styles.miniStatGrid} aria-label={config.plural + ' summary'}>
        <article className={styles.miniStat}>
          <span className={styles.miniStatIcon}><Layers size={18} aria-hidden="true" /></span>
          <span>
            <small>{config.totalLabel}</small>
            <strong>{pagination.total}</strong>
          </span>
        </article>
        <article className={styles.miniStat}>
          <span className={styles.miniStatIcon}><CheckCircle2 size={18} aria-hidden="true" /></span>
          <span>
            <small>Active on this page</small>
            <strong>{pageActive}</strong>
          </span>
        </article>
        <article className={styles.miniStat}>
          <span className={styles.miniStatIcon}><Ban size={18} aria-hidden="true" /></span>
          <span>
            <small>Inactive on this page</small>
            <strong>{pageInactive}</strong>
          </span>
        </article>
        <article className={styles.miniStat}>
          <span className={styles.miniStatIcon}><Images size={18} aria-hidden="true" /></span>
          <span>
            <small>Photos on this page</small>
            <strong>{pagePhotos}</strong>
          </span>
        </article>
      </section>

      <section className={clsx(styles.card, styles.catalogCard)}>
        <div className={styles.catalogToolbar}>
          <form className={styles.searchForm} onSubmit={submitSearch} role="search">
            <Search size={17} className={styles.searchIcon} aria-hidden="true" />
            <input
              className={styles.searchInput}
              type="search"
              value={searchInput}
              onChange={event => setSearchInput(event.target.value)}
              placeholder={config.searchPlaceholder}
              aria-label={config.searchPlaceholder}
            />
            {searchInput && (
              <button type="button" className={styles.searchClear} onClick={clearSearch} aria-label="Clear search">
                <X size={15} />
              </button>
            )}
            <button type="submit" className={styles.searchSubmit}>Search</button>
          </form>
          {query && (
            <p className={styles.searchNote}>
              Results for <strong>“{query}”</strong>
            </p>
          )}
        </div>

        {loading ? (
          <LoadingState label={'Loading ' + config.plural.toLowerCase() + '…'} />
        ) : error && items.length === 0 ? (
          <EmptyState
            icon={<AlertTriangle size={24} />}
            title={'Could not load ' + config.plural.toLowerCase()}
            message={error}
            action={
              <button type="button" className={styles.btnPrimary} onClick={() => setRefreshToken(token => token + 1)}>
                <RefreshCw size={16} aria-hidden="true" /> Try again
              </button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<EntityIcon size={24} />}
            title={config.emptyTitle}
            message={config.emptyMessage}
            action={
              <button type="button" className={styles.btnPrimary} onClick={() => setModal({ itemId: 'new' })}>
                <Plus size={16} aria-hidden="true" /> {config.addLabel}
              </button>
            }
          />
        ) : (
          <>
            {error && (
              <div className={styles.noticeWarning} role="status">
                <AlertTriangle size={17} aria-hidden="true" />
                <span>{error}</span>
                <button type="button" className={styles.noticeAction} onClick={() => setRefreshToken(token => token + 1)}>
                  Retry
                </button>
              </div>
            )}
            <div className={styles.tableScroll}>
              <table className={clsx(styles.table, styles.catalogTable)}>
                <thead>
                  <tr>
                    <th>{config.singular}</th>
                    <th>Status</th>
                    <th>Gallery</th>
                    <th className={styles.thRight}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map(item => {
                    const name = itemName(kind, item);
                    const status = itemStatus(kind, item);
                    const images = itemImages(item);
                    const activeImages = images.filter(image => imageStatusOf(kind, image).toLowerCase() !== 'inactive').length;
                    const cover = coverOf(kind, item);
                    const busy = statusBusyId === item.id;
                    const isActive = status.toLowerCase() === 'active';
                    return (
                      <tr key={item.id}>
                        <td>
                          <div className={styles.catalogNameCell}>
                            <CatalogThumb className={styles.catalogThumb} src={cover} alt={name + ' photo'} />
                            <span>
                              <strong>{name}</strong>
                              <small>ID #{item.id} · {images.length ? activeImages + ' of ' + images.length + ' photos live' : 'No photos yet'}</small>
                            </span>
                          </div>
                        </td>
                        <td><Badge tone={activeStatusTone(status)}>{isActive ? 'Active' : 'Inactive'}</Badge></td>
                        <td>
                          <span className={styles.galleryCount}>
                            <Images size={15} aria-hidden="true" />
                            {images.length} {images.length === 1 ? 'photo' : 'photos'}
                          </span>
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            <button
                              type="button"
                              className={styles.btnSoftSm}
                              onClick={() => setModal({ itemId: item.id })}
                            >
                              <Pencil size={14} aria-hidden="true" /> Edit
                            </button>
                            <button
                              type="button"
                              className={clsx(styles.btnGhostSm, isActive ? styles.btnDeactivate : styles.btnActivate)}
                              onClick={() => void toggleStatus(item)}
                              disabled={busy || statusBusyId !== null}
                            >
                              {busy
                                ? <Spinner size={14} />
                                : isActive
                                  ? <Ban size={14} aria-hidden="true" />
                                  : <CheckCircle2 size={14} aria-hidden="true" />}
                              {isActive ? 'Deactivate' : 'Activate'}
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
              page={pagination.currentPage}
              lastPage={pagination.lastPage}
              total={pagination.total}
              from={pagination.from}
              to={pagination.to}
              onChange={nextPage => setPage(nextPage)}
            />
          </>
        )}
      </section>

      {modal && (
        <CatalogFormModal
          kind={kind}
          itemId={modal.itemId}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Create / edit dialog                                                        */
/* -------------------------------------------------------------------------- */

type EditableImage = {
  key: string;
  id?: number;
  existingName?: string;
  preview: string;
  file?: File | null;
  sortOrder: number;
  status: string;
};

function CatalogFormModal({
  kind,
  itemId,
  onClose,
  onSaved,
}: {
  kind: CatalogKind;
  itemId: number | 'new';
  onClose: () => void;
  onSaved: () => void;
}) {
  const config = CATALOG_CONFIG[kind];
  const isEdit = itemId !== 'new';
  const { notify } = useToast();

  const [name, setName] = useState('');
  const [status, setStatus] = useState('Active');
  const [images, setImages] = useState<EditableImage[]>([]);
  const [initialLoading, setInitialLoading] = useState(isEdit);
  const [loadError, setLoadError] = useState('');
  const [formError, setFormError] = useState('');
  const [nameError, setNameError] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<EditableImage | null>(null);
  const [deletingImage, setDeletingImage] = useState(false);
  const blobUrls = useRef<Set<string>>(new Set());

  useEffect(() => {
    const urls = blobUrls.current;
    return () => {
      urls.forEach(url => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (!isEdit) return;
    let active = true;
    setInitialLoading(true);
    setLoadError('');
    const request = kind === 'hall' ? getHall(itemId) : getFunctionItem(itemId);
    request
      .then(detail => {
        if (!active) return;
        setName(itemName(kind, detail));
        setStatus(itemStatus(kind, detail) || 'Active');
        const sorted = [...itemImages(detail)].sort((a, b) => imageSort(kind, a) - imageSort(kind, b));
        setImages(sorted.map((image, index) => {
          const label = String(imageName(kind, image) || '');
          return {
            key: 'existing-' + (image.id ?? index),
            id: image.id !== undefined ? Number(image.id) : undefined,
            existingName: label,
            preview: resolveImageUrl(label, config.imageKind, noImageUrl()),
            file: null,
            sortOrder: imageSort(kind, image) || index + 1,
            status: imageStatusOf(kind, image),
          };
        }));
      })
      .catch(err => {
        if (active) setLoadError(errorMessage(err, 'We could not load these details.'));
      })
      .finally(() => {
        if (active) setInitialLoading(false);
      });
    return () => {
      active = false;
    };
  }, [kind, itemId, isEdit, config.imageKind]);

  const imageCount = images.length;

  const releaseBlob = (url: string) => {
    if (url.startsWith('blob:') && blobUrls.current.delete(url)) URL.revokeObjectURL(url);
  };

  const handleAddFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter(file => file.type.startsWith('image/'));
    event.target.value = '';
    if (!files.length) {
      setFormError('Please choose image files (JPG, PNG or WebP).');
      return;
    }
    setFormError('');
    let nextOrder = images.reduce((max, image) => Math.max(max, image.sortOrder), 0);
    const stamp = Date.now();
    const additions: EditableImage[] = files.map((file, index) => {
      nextOrder += 1;
      const url = URL.createObjectURL(file);
      blobUrls.current.add(url);
      return {
        key: 'new-' + stamp + '-' + index + '-' + Math.random().toString(36).slice(2, 7),
        preview: url,
        file,
        sortOrder: nextOrder,
        status: 'Active',
      };
    });
    setImages(prev => [...prev, ...additions]);
  };

  const handleReplaceFile = (key: string, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Please choose an image file (JPG, PNG or WebP).');
      return;
    }
    const current = images.find(image => image.key === key);
    if (!current) return;
    const url = URL.createObjectURL(file);
    blobUrls.current.add(url);
    releaseBlob(current.preview);
    setImages(prev => prev.map(image => image.key === key ? { ...image, file, preview: url } : image));
    setFormError('');
  };

  const removeLocalImage = (image: EditableImage) => {
    releaseBlob(image.preview);
    setImages(prev => prev.filter(row => row.key !== image.key));
  };

  const handleRemove = (image: EditableImage) => {
    if (image.id !== undefined) setPendingDelete(image);
    else removeLocalImage(image);
  };

  const confirmDeleteExisting = async () => {
    const target = pendingDelete;
    if (!target || target.id === undefined) return;
    setDeletingImage(true);
    try {
      if (kind === 'hall') await deleteHallImage(target.id);
      else await deleteFunctionImage(target.id);
      removeLocalImage(target);
      setPendingDelete(null);
      notify('Photo removed from the gallery.', 'success');
    } catch (err) {
      notify(errorMessage(err, 'Could not remove that photo. Please try again.'), 'error');
    } finally {
      setDeletingImage(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (saving) return;
    setFormError('');
    setNameError('');
    if (!name.trim()) {
      setNameError('Please enter a ' + config.nameLabel.toLowerCase() + '.');
      return;
    }
    const payloadImages: CatalogImagePayload[] = [];
    for (const image of images) {
      if (image.id !== undefined) {
        payloadImages.push({
          kind: 'existing',
          id: image.id,
          file: image.file ?? null,
          sortOrder: image.sortOrder,
          status: image.status,
          existingName: image.existingName,
        });
      } else if (image.file) {
        payloadImages.push({
          kind: 'new',
          file: image.file,
          sortOrder: image.sortOrder,
          status: image.status,
        });
      }
    }
    const payload: CatalogPayload = {
      name: name.trim(),
      status,
      images: payloadImages,
    };
    setSaving(true);
    try {
      if (kind === 'hall') {
        if (isEdit) await updateHall(itemId, payload);
        else await createHall(payload);
      } else if (isEdit) {
        await updateFunctionItem(itemId, payload);
      } else {
        await createFunctionItem(payload);
      }
      notify(config.singular + (isEdit ? ' updated' : ' added') + ' successfully.', 'success');
      onSaved();
    } catch (err) {
      setFormError(errorMessage(err, 'We could not save the ' + config.singular.toLowerCase() + '. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (!saving && !deletingImage) onClose();
  };

  return (
    <>
      <Modal
        title={isEdit ? config.modalEditTitle : config.modalCreateTitle}
        eyebrow={config.eyebrow}
        subtitle={config.modalSubtitle}
        size="lg"
        onClose={handleClose}
      >
        {initialLoading ? (
          <div className={styles.modalBody}>
            <LoadingState label="Loading details…" />
          </div>
        ) : loadError ? (
          <div className={styles.modalBody}>
            <EmptyState
              icon={<AlertTriangle size={24} />}
              title="Details unavailable"
              message={loadError}
              action={<button type="button" className={styles.btnSoft} onClick={onClose}>Close</button>}
            />
          </div>
        ) : (
          <form className={styles.catalogForm} onSubmit={handleSubmit} noValidate>
            <div className={styles.modalBody}>
              {formError && (
                <div className={styles.formError} role="alert">
                  <AlertTriangle size={17} aria-hidden="true" />
                  <span>{formError}</span>
                </div>
              )}

              <div className={styles.formGridTwo}>
                <label className={styles.field}>
                  <span className={styles.fieldLabel}>{config.nameLabel} <em>*</em></span>
                  <input
                    className={clsx(styles.input, nameError && styles.inputError)}
                    type="text"
                    value={name}
                    onChange={event => {
                      setName(event.target.value);
                      if (nameError) setNameError('');
                    }}
                    placeholder={config.namePlaceholder}
                    maxLength={140}
                    disabled={saving}
                    aria-invalid={nameError ? true : undefined}
                    autoFocus={!isEdit}
                  />
                  {nameError && <span className={styles.fieldError} role="alert">{nameError}</span>}
                </label>

                <label className={styles.field}>
                  <span className={styles.fieldLabel}>Visibility</span>
                  <select
                    className={styles.select}
                    value={status}
                    onChange={event => setStatus(event.target.value)}
                    disabled={saving}
                  >
                    <option value="Active">Active — visible on the website</option>
                    <option value="Inactive">Inactive — hidden from the website</option>
                  </select>
                  <span className={styles.fieldHint}>Active {config.plural.toLowerCase()} appear on the public website and booking form.</span>
                </label>
              </div>

              <div className={styles.gallerySection}>
                <div className={styles.galleryHead}>
                  <div>
                    <h3 className={styles.galleryTitle}>{config.imageLabel}</h3>
                    <p className={styles.gallerySub}>
                      {imageCount
                        ? imageCount + ' ' + (imageCount === 1 ? 'photo' : 'photos') + ' · saved in ascending sort order'
                        : 'No photos added yet'}
                    </p>
                  </div>
                  <label className={styles.btnSoft}>
                    <Upload size={16} aria-hidden="true" /> Add photos
                    <input
                      className={styles.srOnly}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleAddFiles}
                      disabled={saving}
                    />
                  </label>
                </div>

                {imageCount === 0 ? (
                  <div className={styles.galleryEmpty}>
                    <span aria-hidden="true"><ImagePlus size={24} /></span>
                    <p>{config.imageEmpty}</p>
                    <label className={styles.btnGhostSm}>
                      <Upload size={14} aria-hidden="true" /> Choose photos
                      <input
                        className={styles.srOnly}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handleAddFiles}
                        disabled={saving}
                      />
                    </label>
                  </div>
                ) : (
                  <div className={styles.imageGrid}>
                    {images.map((image, index) => (
                      <article key={image.key} className={styles.imageCard}>
                        <div className={styles.imagePreview}>
                          <img
                            src={image.preview}
                            alt={'Photo ' + (index + 1) + ' preview'}
                            onError={event => {
                              const target = event.currentTarget;
                              if (!target.dataset.fallback) {
                                target.dataset.fallback = '1';
                                target.src = noImageUrl();
                              }
                            }}
                          />
                          {!image.id && <span className={styles.newTag}>New</span>}
                          {image.file && image.id !== undefined && <span className={styles.newTag}>Replaced</span>}
                        </div>
                        <div className={styles.imageFields}>
                          <label className={styles.imageField}>
                            <span>Sort order</span>
                            <input
                              className={styles.inputSm}
                              type="number"
                              min={1}
                              max={999}
                              value={image.sortOrder}
                              onChange={event => {
                                const nextOrder = Math.max(1, Math.round(Number(event.target.value) || 1));
                                setImages(prev => prev.map(row => row.key === image.key ? { ...row, sortOrder: nextOrder } : row));
                              }}
                              disabled={saving}
                              aria-label={'Sort order for photo ' + (index + 1)}
                            />
                          </label>
                          <label className={styles.imageField}>
                            <span>Status</span>
                            <select
                              className={styles.selectSm}
                              value={image.status}
                              onChange={event => {
                                const nextStatus = event.target.value;
                                setImages(prev => prev.map(row => row.key === image.key ? { ...row, status: nextStatus } : row));
                              }}
                              disabled={saving}
                              aria-label={'Status for photo ' + (index + 1)}
                            >
                              <option value="Active">Active</option>
                              <option value="Inactive">Inactive</option>
                            </select>
                          </label>
                        </div>
                        <div className={styles.imageActions}>
                          <label className={styles.imageActionBtn}>
                            <RefreshCw size={13} aria-hidden="true" /> Replace
                            <input
                              className={styles.srOnly}
                              type="file"
                              accept="image/*"
                              onChange={event => handleReplaceFile(image.key, event)}
                              disabled={saving}
                            />
                          </label>
                          <button
                            type="button"
                            className={clsx(styles.imageActionBtn, styles.imageRemoveBtn)}
                            onClick={() => handleRemove(image)}
                            disabled={saving}
                          >
                            <Trash2 size={13} aria-hidden="true" /> Remove
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className={styles.modalFooter}>
              <p className={styles.modalFootNote}>
                {isEdit ? 'Existing photos are kept unless you remove or replace them.' : 'You can add or change photos any time.'}
              </p>
              <div className={styles.modalFootActions}>
                <button type="button" className={styles.btnGhost} onClick={handleClose} disabled={saving || deletingImage}>
                  Cancel
                </button>
                <button type="submit" className={styles.btnPrimary} disabled={saving || deletingImage}>
                  {saving && <Spinner size={16} />}
                  {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create ' + config.singular.toLowerCase()}
                </button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={pendingDelete !== null}
        title="Remove this photo?"
        message="This photo will be deleted from the gallery right away. This action cannot be undone."
        confirmLabel="Remove photo"
        busy={deletingImage}
        onConfirm={() => void confirmDeleteExisting()}
        onClose={() => { if (!deletingImage) setPendingDelete(null); }}
      />
    </>
  );
}

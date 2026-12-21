import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './tripPlanner.css';
import { Icon } from './Icon';
import { mapLabels } from '../i18n/translations';
import {
  coord,
  duration,
  lookup,
  mapKey,
  road,
  validPoint,
  type TripMap,
  type Place,
} from '../lib/tripMap';
import { readLocal, storeLocal, vaultOwner } from '../lib/localVault';
type Stop = { label: string; point?: Place };
type Props = {
  guest?:boolean;
  lang: string;
  labels: string[];
  saved?: TripMap;
  onApply: (data: TripMap) => void;
  close: () => void;
};
export default function TripPlanner({
  guest=false,
  lang,
  labels,
  saved,
  onApply,
  close,
}: Props) {
  const t = mapLabels(lang);
  const [stops, setStops] = useState<Stop[]>(() =>
    labels.map((label, i) => ({ label, point: saved?.points[i] })),
  );
  const [i, index] = useState(0),
    last = stops.length - 1;
  const [historyList, historyMode] = useState(false);
  const [results, show] = useState<Place[] | null>(null);
  const [renaming, rename] = useState(false);
  const [message, msg] = useState(''),
    [busy, wait] = useState(false),
    [tiles, errorTiles] = useState(false);
  const [preview, draw] = useState<ReturnType<parse> | null>(null);
  const fitted=useRef<typeof preview>(null);
  type parse = typeof import('../lib/tripMap').parseRoad;
  const [retry, reload] = useState(0),
    [problem, fail] = useState(false);
  const [recents, recent] = useState<Place[]>([]),
    [stars, favorites] = useState<Place[]>([]);
  const owner = useRef(vaultOwner()).current;
  const dialog = useRef<HTMLDialogElement>(null),
    box = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const req = useRef<AbortController | null>(null),
    tap = useRef<(p: L.LatLng) => void>(() => {});
  const current = stops[i],
    point = current.point;
  const name = (n: number) =>
    n === 0 ? t.pickup : n === last ? t.drop : t.via + ' ' + n;
  useEffect(() => {
    dialog.current
      ?.querySelector('.geo-tabs [aria-pressed=true]')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [i]);
  const ready = stops.every((x) => x.point);
  const routeKey = stops.map((s) => (s.point ? coord(s.point) : '')).join('|');
  const pinned = point && stars.some((p) => coord(p) === coord(point));
  function reset() {
    req.current?.abort();
    req.current = null;
    wait(false);
    msg('');
    show(null);
    rename(false);
  }
  function choose(n: number) {
    reset();
    index(n);
    const p = stops[n].point;
    if (p) map.current?.setView([p.lat, p.lon], 16);
  }
  function update(s: Stop) {
    setStops((old) => old.map((v, n) => (n === i ? s : v)));
    if (!s.point || !point || coord(s.point) !== coord(point)) {
      draw(null);
      fail(false);
    }
  }
  function place(p: Place) {
    reset();
    update({ label: p.label, point: p });
    map.current?.setView([p.lat, p.lon], 16);
  }
  function begin() {
    reset();
    wait(true);
    const controller = new AbortController();
    req.current = controller;
    return controller;
  }
  async function pin(y: number, x: number) {
    const p = { lat: y, lon: x, label: '' };
    p.label = coord(p);
    const job = begin();
    update({ label: p.label, point: p });
    const timer = setTimeout(() => job.abort(), 9000);
    try {
      const [match] = await lookup(
        { lat: String(y), lon: String(x) },
        job.signal,
      );
      if (req.current === job && match)
        setStops((old) =>
          old.map((v, n) =>
            n === i
              ? { label: match.label, point: { ...p, label: match.label } }
              : v,
          ),
        );
    } catch {
      if (req.current === job) msg(t.empty);
    } finally {
      clearTimeout(timer);
      if (req.current === job) wait(false);
    }
  }
  tap.current = (p) => {
    const a = p.wrap();
    if (Math.abs(a.lat) <= 90) void pin(a.lat, a.lng);
  };
  async function search() {
    const q = current.label.trim();
    if (!q) return;
    const job = begin();
    const timer = setTimeout(() => job.abort(), 10000);
    try {
      const matches = await lookup(
        {
          text: q,
          filter: 'countrycode:in',
          lang: lang === 'hi' ? 'hi' : 'en',
        },
        job.signal,
      );
      if (req.current !== job) return;
      historyMode(false);
      if (matches.length) show(matches);
      else msg(t.empty);
    } catch {
      if (req.current === job) msg(t.fail);
    } finally {
      clearTimeout(timer);
      if (req.current === job) wait(false);
    }
  }
  function locate() {
    const job = begin();
    function denied() {
      if (req.current === job) {
        wait(false);
        msg(t.noGPS);
      }
    }
    if (!navigator.geolocation) return denied();
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        if (req.current !== job) return;
        map.current?.setView([c.latitude, c.longitude], 17);
        void pin(c.latitude, c.longitude);
      },
      denied,
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    );
  }
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const key = { ...history.state, sbMap: true };
    const task = setTimeout(() => history.pushState(key, '', location.href), 0);
    const back = () => close();
    window.addEventListener('popstate', back);
    let live = true;
    if(!guest) for (const [k, fn] of [
      ['map-recent', recent],
      ['map-stars', favorites],
    ] as const)
      void readLocal<Place[]>(k, owner)
        .then((v) => {
          if (live && Array.isArray(v)) fn(v.filter(validPoint));
        })
        .catch(() => {});
    return () => {
      clearTimeout(task);
      live = false;
      req.current?.abort();
      req.current = null;
      window.removeEventListener('popstate', back);
      if (history.state?.sbMap) history.back();
      document.body.style.overflow = old;
      d.close();
    };
  }, []);
  useEffect(() => {
    const m = L.map(box.current!, {
      zoomControl: false,
      attributionControl: false,
      preferCanvas: true,
      zoomAnimation: false,
      fadeAnimation: false,
      minZoom: 3,
      maxZoom: 19,
      worldCopyJump: true,
    });
    map.current = m;
    const p = stops[0].point;
    m.setView(p ? [p.lat, p.lon] : [26.58, 82.45], p ? 15 : 9);
    const style = document.documentElement.classList.contains('dark')
      ? 'dark-matter'
      : 'osm-bright';
    const layer = L.tileLayer(
      'https://maps.geoapify.com/v1/tile/' +
        style +
        '/{z}/{x}/{y}.png?apiKey=' +
        encodeURIComponent(mapKey),
      {
        referrerPolicy: 'strict-origin',
        maxNativeZoom: 18,
        maxZoom: 19,
        keepBuffer: 1,
      },
    );
    layer.on('tileerror', () => errorTiles(true)).addTo(m);
    m.on('click', (e) => tap.current(e.latlng));
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    return () => {
      resize.disconnect();
      m.remove();
      map.current = null;
    };
  }, [retry]);
  useEffect(() => {
    const m = map.current!;
    const group = L.layerGroup().addTo(m);
    const css = getComputedStyle(dialog.current!);
    if (preview) {
      const line = L.polyline(preview.path, {
        weight: 6,
        color: css.getPropertyValue('--info').trim(),
        opacity: 1,
        interactive: false,
      }).addTo(group);
      if (preview!==fitted.current) m.fitBounds(line.getBounds(), {
        padding: [42, 42],
        maxZoom: 16,
        animate: false,
      });
    }
    fitted.current=preview;
    stops.forEach(({ point: p }, n) => {
      if (!p) return;
      const icon = L.divIcon({
        className:
          'geo-dot' + (n === 0 ? ' start' : '') + (n === i ? ' selected' : ''),
        html: n === 0 ? 'A' : n === last ? 'B' : String(n),
        iconSize: [32, 32],
        iconAnchor: [16, 16],
      });
      const marker = L.marker([p.lat, p.lon], {
        icon,
        draggable: n === i,
        title: name(n),
        alt: name(n),
      }).addTo(group);
      marker.on('click', () => choose(n));
      marker.on('dragend', () => tap.current(marker.getLatLng()));
    });
    return () => {
      group.remove();
    };
  }, [routeKey, preview, i, retry]);
  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    let live = true;
    const timeout = setTimeout(() => controller.abort(), 14000);
    const timer = setTimeout(
      () =>
        road(
          stops.map((s) => s.point!),
          controller.signal,
        )
          .then((line) => {
            if (live) {
              draw(line);
              fail(false);
            }
          })
          .catch(() => {
            if (live) fail(true);
          }),
      450,
    );
    return () => {
      live = false;
      clearTimeout(timer);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [routeKey, retry, ready]);
  function restructure(next: Stop[], active: number) {
    reset();
    draw(null);
    fail(false);
    setStops(next);
    index(active);
  }
  function apply() {
    if (!preview || !ready || busy || owner !== vaultOwner()) return;
    const points = stops.map((s) => s.point!);
    const list = [...points, ...recents]
      .filter((p, n, a) => a.findIndex((v) => coord(v) === coord(p)) === n)
      .slice(0, 10);
    if(!guest) void storeLocal('map-recent', list, owner).catch(() => {});
    onApply({ points, meters: preview.meters, seconds: preview.seconds });
  }
  function star() {
    if (!point) return;
    const list = pinned
      ? stars.filter((p) => coord(p) !== coord(point))
      : [point, ...stars].slice(0, 20);
    favorites(list);
    if(!guest) void storeLocal('map-stars', list, owner).catch(() => msg(t.fail));
  }
  const savedPoints = [
    ...stars,
    ...recents.filter((p) => !stars.some((s) => coord(s) === coord(p))),
  ];
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={t.title}
      className="geo"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="geo-shell">
        <header>
          <Icon name="route" />
          <strong>{t.title}</strong>
          <button aria-label={t.close} onClick={close}>
            <Icon name="x" />
          </button>
        </header>
        <div className="geo-tabs">
          {stops.map((s, n) => (
            <button key={n} aria-pressed={i === n} onClick={() => choose(n)}>
              {s.point ? (
                <Icon name="checkCircle" size={16} />
              ) : (
                <b>{n === 0 ? 'A' : n === last ? 'B' : n}</b>
              )}
              {name(n)}
            </button>
          ))}
          {!guest&&<button
            disabled={last >= 5}
            onClick={() =>
              restructure(
                [...stops.slice(0, -1), { label: '' }, stops[last]],
                last,
              )
            }
          >
            <Icon name="plus" size={16} />
            {t.via}
          </button>}
          <button
            aria-label={t.swap}
            onClick={() => restructure([...stops].reverse(), last - i)}
          >
            <Icon name="sort" />
          </button>
        </div>
        <div className="geo-query">
          <div className="geo-row">
            <input
              aria-label={name(i)}
              placeholder={t.search}
              value={current.label}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                  void search();
                }
              }}
              onChange={(e) => {
                reset();
                update({ label: e.target.value });
              }}
            />
            {i > 0 && i < last && (
              <button
                aria-label={t.remove}
                onClick={() =>
                  restructure(
                    stops.filter((_, n) => i !== n),
                    i - 1,
                  )
                }
              >
                <Icon name="trash" />
              </button>
            )}
            <button
              aria-label={t.saved}
              onClick={() => {
                reset();
                historyMode(true);
                show(results ? null : savedPoints);
              }}
            >
              <Icon name="history" />
            </button>
            <button
              className="geo-find"
              aria-label={t.search}
              disabled={busy || !current.label.trim()}
              onClick={search}
            >
              <Icon name="search" />
            </button>
          </div>
          {results && (
            <div className="geo-results">
              <div className="geo-row">
                <strong>{historyList ? t.saved : name(i)}</strong>
                <button aria-label={t.close} onClick={reset}>
                  <Icon name="x" />
                </button>
              </div>
              {!results.length && <p>{t.empty}</p>}
              {results.map((p, n) => (
                <button key={n} onClick={() => place(p)}>
                  <Icon
                    name={
                      stars.some((s) => coord(s) === coord(p))
                        ? 'star'
                        : 'mapPin'
                    }
                  />
                  {p.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="geo-view">
          <div ref={box} className="sb-geo-map" aria-label={t.title} />
          <span className="geo-target" aria-hidden="true" />
          <aside>
            <button aria-label="+" onClick={() => map.current?.zoomIn()}>
              <Icon name="plus" />
            </button>
            <button aria-label="−" onClick={() => map.current?.zoomOut()}>
              <Icon name="minus" />
            </button>
            <button aria-label={t.gps} onClick={locate}>
              <Icon name="locate" />
            </button>
          </aside>
          <button
            className="geo-center"
            onClick={() => tap.current(map.current!.getCenter())}
          >
            <Icon name="mapPin" size={16} />
            {t.centre}
          </button>
          <small>
            <a
              href="https://www.geoapify.com/"
              target="_blank"
              rel="noreferrer"
            >
              Powered by Geoapify
            </a>{' '}
            ·{' '}
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noreferrer"
            >
              © OpenStreetMap contributors
            </a>{' '}
            ·{' '}
            <a
              href="https://carto.com/attributions"
              target="_blank"
              rel="noreferrer"
            >
              © CARTO
            </a>
          </small>
        </div>
        <footer>
          {(tiles || problem) && (
            <button
              className="geo-error"
              onClick={() => {
                errorTiles(false);
                fail(false);
                reload((n) => n + 1);
              }}
            >
              {tiles ? t.fail : t.routeError} · {t.retry}
            </button>
          )}
          <div className="geo-row">
            <div role="status">
              {point && renaming ? (
                <input
                  className="geo-label"
                  autoFocus
                  aria-label={t.label}
                  value={current.label}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const label = e.target.value;
                    update({
                      label,
                      point: { ...point, label: label.trim() || coord(point) },
                    });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') rename(false);
                  }}
                />
              ) : (
                <strong>
                  {busy ? t.busy : message || point?.label || t.pin}
                </strong>
              )}
              {point && <small>{coord(point)}</small>}
            </div>
            {point && !busy && (
              <button aria-label={t.label} onClick={() => rename(!renaming)}>
                <Icon name={renaming ? 'check' : 'edit'} />
              </button>
            )}
            {point && (
              <button
                aria-label={t.favorite}
                aria-pressed={!!pinned}
                onClick={star}
              >
                <Icon name="star" fill={pinned ? 'currentColor' : 'none'} />
              </button>
            )}
          </div>
          <div className="geo-row">
            {ready ? (
              <div>
                <strong>
                  {preview
                    ? (preview.meters / 1000).toFixed(1) + ' km'
                    : problem
                      ? '—'
                      : t.busy}
                </strong>
                <small>
                  {t.one}
                  {preview ? ' · ' + duration(preview.seconds) : ''}
                </small>
              </div>
            ) : (
              <strong>
                {stops.filter((s) => s.point).length} / {stops.length}
              </strong>
            )}
            <button
              className="geo-apply"
              disabled={busy || (ready ? !preview : !point)}
              onClick={() =>
                ready ? apply() : choose(stops.findIndex((s) => !s.point))
              }
            >
              {ready ? t.apply : t.next}
              <Icon name={ready ? 'check' : 'arrowRight'} />
            </button>
          </div>
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}

import { forwardRef, useEffect, useMemo, useRef, useState } from "react";
import { toBlob } from "html-to-image";
import { Icon } from "./Icon";
import { Logo } from "./Logo";
import { Sheet } from "./Sheet";
import { useYahooData, YahooAttribution, YAHOO_ATTRIBUTION } from "./YahooAttribution";

/** What a shareable card shows. Built fresh when the "hide names" toggle changes. */
export interface ShareCardData {
  /** Small line above the big value, e.g. "Chris · Luck". */
  eyebrow: string;
  value: string;
  tone?: "good" | "bad";
  /** One sentence under the value. */
  headline: string;
  /** Supporting label/value pairs, shown on the taller formats. */
  rows?: [string, string][];
  /** File name stem for the saved image. */
  slug: string;
}

type Format = "story" | "post" | "square" | "text";

const FORMATS: { id: Format; label: string }[] = [
  { id: "story", label: "Story" },
  { id: "post", label: "Post 4:5" },
  { id: "square", label: "Square" },
  { id: "text", label: "Text" },
];

/** Card sizes in CSS px; images are captured at 3x (1080 px wide). */
const SIZES: Record<Exclude<Format, "text">, [number, number]> = {
  story: [360, 640],
  post: [360, 450],
  square: [360, 360],
};
const PREVIEW_HEIGHT = 270;

const siteUrl = () => `${location.origin}${location.pathname}`;
const siteLabel = () => `${location.host}${location.pathname}`.replace(/\/$/, "");

function shareText(card: ShareCardData, league: string | null, yahoo: boolean) {
  return [
    `${card.eyebrow}: ${card.value}`,
    card.headline,
    ...(card.rows ?? []).map(([k, v]) => `${k}: ${v}`),
    league ? `(${league})` : null,
    `How salty are you? ${siteUrl()}`,
    yahoo ? YAHOO_ATTRIBUTION : null,
  ].filter(Boolean).join("\n");
}

const ShareCard = forwardRef<HTMLDivElement, { card: ShareCardData; format: Exclude<Format, "text">; league: string | null }>(
  function ShareCard({ card, format, league }, ref) {
    const yahoo = useYahooData();
    const [w, h] = SIZES[format];
    const rows = format === "square" ? [] : (card.rows ?? []).slice(0, format === "story" ? 4 : 3);
    return (
      <div ref={ref} className={`share-card ${format} ${card.tone ?? ""}${card.value.length > 5 ? " long" : ""}`} style={{ width: w, height: h }}>
        <div className="sc-top">
          <span className="sc-brand"><Logo size={22} /> Fantasy Salt</span>
          {league && <span className="sc-league">{league}</span>}
        </div>
        <div className="sc-fill" />
        <div className="sc-eyebrow">{card.eyebrow}</div>
        <div className="sc-value">{card.value}</div>
        <div className="sc-headline">{card.headline}</div>
        {rows.length > 0 && (
          <dl className="sc-rows">
            {rows.map(([k, v]) => (
              <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
            ))}
          </dl>
        )}
        <div className="sc-fill" />
        <div className="sc-foot">
          <strong>How salty are you?</strong>
          <span>{siteLabel()}</span>
        </div>
        {yahoo && <div className="sc-credit"><YahooAttribution link={false} /></div>}
      </div>
    );
  },
);

export function ShareSheet({
  title, league, make, onClose,
}: {
  title: string;
  league: string;
  make: (hideNames: boolean) => ShareCardData;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<Format>("post");
  const [showLeague, setShowLeague] = useState(true);
  const [hideNames, setHideNames] = useState(false);
  const [status, setStatus] = useState<string>();
  const card = useMemo(() => make(hideNames), [make, hideNames]);
  const leagueLabel = showLeague ? league : null;
  const yahoo = useYahooData();
  const text = shareText(card, leagueLabel, yahoo);
  const cardRef = useRef<HTMLDivElement>(null);

  // Render the PNG ahead of time: iOS only allows the share sheet right after a tap,
  // so the image has to be ready before the user presses Share.
  // Each result is tagged with the settings it was drawn from. A result for other
  // settings (e.g. drawn before "hide names" was ticked) is never used, so a stale
  // image can't be shared even in the moment before the redraw starts.
  // "failed" means this browser couldn't draw it; image actions then fall back to text.
  const imageKey = `${format}|${hideNames}|${leagueLabel ?? ""}`;
  const [image, setImage] = useState<{ key: string; blob: Blob | null } | null>(null);
  useEffect(() => {
    if (format === "text") return;
    let cancelled = false;
    const key = imageKey;
    document.fonts.ready
      .then(() => (cardRef.current ? toBlob(cardRef.current, { pixelRatio: 3 }) : null))
      .then((b) => { if (!cancelled) setImage({ key, blob: b }); })
      .catch(() => { if (!cancelled) setImage({ key, blob: null }); });
    return () => { cancelled = true; };
  }, [imageKey, card]);
  const current = format !== "text" && image?.key === imageKey ? image : null;
  const blob = current?.blob ?? null;
  const drawing = format !== "text" && !current;
  const imageFailed = !!current && !current.blob;

  const flash = (msg: string) => {
    setStatus(msg);
    window.setTimeout(() => setStatus((s) => (s === msg ? undefined : s)), 2000);
  };
  const fileName = `fantasy-salt-${card.slug}.png`;
  const imageFile = () => (blob ? new File([blob], fileName, { type: "image/png" }) : null);

  async function share() {
    try {
      const file = format === "text" ? null : imageFile();
      if (file && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], text: siteUrl() });
      } else if (navigator.share) {
        await navigator.share({ text });
      } else if (file) {
        save();
      } else {
        await copyText();
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") flash("Couldn't open sharing on this device");
    }
  }

  async function copyImage() {
    if (!blob) return flash(drawing ? "Still drawing the image…" : "Couldn't draw the image; try Copy text");
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      flash("Image copied");
    } catch {
      flash("Copying images isn't supported here; try Save");
    }
  }

  function save() {
    if (!blob) return flash(drawing ? "Still drawing the image…" : "Couldn't draw the image; try Copy text");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy(value: string, done: string) {
    try {
      await navigator.clipboard.writeText(value);
      flash(done);
    } catch {
      flash("Couldn't copy here; your browser blocked the clipboard");
    }
  }
  const copyText = () => copy(text, "Text copied");
  // Without the league name, link to the site, not to this league (#leagueId).
  const copyLink = () => copy(showLeague ? location.href : siteUrl(), "Link copied");

  const canCopyImage = typeof ClipboardItem !== "undefined";
  const size = format === "text" ? null : SIZES[format];
  const scale = size ? PREVIEW_HEIGHT / size[1] : 1;

  return (
    <Sheet label={`Share ${title}`} title={<h2>Share “{title}”</h2>} onClose={onClose}>
      <div className="share-preview">
        {size ? (
          <div style={{ width: size[0] * scale, height: size[1] * scale }}>
            <div style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}>
              <ShareCard ref={cardRef} card={card} format={format as Exclude<Format, "text">} league={leagueLabel} />
            </div>
          </div>
        ) : (
          <pre className="share-text">{text}</pre>
        )}
      </div>

      <div className="segmented full" role="radiogroup" aria-label="Format">
        {FORMATS.map((f) => (
          <button
            key={f.id}
            role="radio"
            aria-checked={format === f.id}
            className={format === f.id ? "active" : ""}
            onClick={() => setFormat(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="switches">
        <label className="switch-row">
          Show league name
          <input type="checkbox" className="switch" checked={showLeague} onChange={(e) => setShowLeague(e.target.checked)} />
        </label>
        <label className="switch-row">
          Hide other managers' names
          <input type="checkbox" className="switch" checked={hideNames} onChange={(e) => setHideNames(e.target.checked)} />
        </label>
      </div>

      <button className="primary wide" onClick={share} disabled={drawing}>
        <Icon name="share" /> {drawing ? "Drawing image…" : imageFailed ? "Share as text…" : "Share…"}
      </button>
      {imageFailed && <p className="share-status">This browser couldn't draw the image, so sharing will use text.</p>}
      <div className="share-actions">
        {format !== "text" && !imageFailed && canCopyImage && (
          <button className="share-action" onClick={copyImage}><span><Icon name="copy" /></span>Copy image</button>
        )}
        {format !== "text" && !imageFailed && (
          <button className="share-action" onClick={save}><span><Icon name="download" /></span>Save PNG</button>
        )}
        <button className="share-action" onClick={copyText}><span><Icon name="text" /></span>Copy text</button>
        <button className="share-action" onClick={copyLink}><span><Icon name="link" /></span>Copy link</button>
      </div>
      <p className="share-status" role="status">{status}</p>
    </Sheet>
  );
}

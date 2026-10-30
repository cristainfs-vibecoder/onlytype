/* Origem: SuperDoc/src/components/ColorPicker.jsx; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/components/ColorPicker.jsx; cópia local do SuperDoc. */
import { t, useUILanguage, getUILanguage } from "../i18n/index.js";
import { useEffect, useRef, useState } from "react";
import { Popover } from "@base-ui/react/popover";
import {
  ArrowLeftRegular,
  CheckmarkRegular,
  ChevronDownRegular,
  ChevronRightRegular,
  EyedropperRegular,
  LinkMultipleRegular,
} from "@fluentui/react-icons";
import { Button } from "./Button.jsx";
import { addRecentColor, hexToHsv, hexToRgb, hsvToHex, normalizeHex, rgbToHex } from "../lib/colors.js";
import "./color-picker.css";

const RECENTS_KEY = "onlyoffice.style-dialog.recent-colors";
const HUES = ["Azul", "Ciano", "Verde", "Laranja", "Vermelho", "Roxo"];
const TONES = ["claro", "médio", "intenso", "escuro"];
const PALETTE = [
  ["#bfd8fa", "#b8efee", "#c7e8bd", "#ffe0ad", "#fac3c8", "#dbcafa"],
  ["#7cacec", "#62cfce", "#8bc577", "#ffc165", "#ef8292", "#b092e3"],
  ["#397bd4", "#16999f", "#4e983c", "#df861e", "#ce4057", "#8054bd"],
  ["#2458a6", "#12666b", "#306027", "#955114", "#88263a", "#543580"],
].flatMap((row, tone) => row.map((value, hue) => ({ value, hue: HUES[hue], tone: TONES[tone] })));
const NEUTRALS = ["#ffffff", "#d4d4d4", "#999999", "#666666", "#333333", "#000000"].map((value, i) => ({ value, name: ["Branco", "Cinza claro", "Cinza médio", "Cinza", "Cinza escuro", "Preto"][i] }));
function paletteColorName(hue, tone) {
  if (getUILanguage() !== "en") return hue + " " + tone;
  const adjective = t(tone).replace(/^./u, (letter) => letter.toUpperCase());
  return adjective + " " + t(hue).toLowerCase();
}
function readRecentColors() {
  try { const value = JSON.parse(localStorage.getItem(RECENTS_KEY) || "[]"); return Array.isArray(value) ? [...new Set(value.map(normalizeHex).filter(Boolean))].slice(0, 6) : []; } catch { return []; }
}

function Swatches({ colors, label, value, onApply }) {
  useUILanguage();
  const refs = useRef([]);
  const [active, setActive] = useState(() => Math.max(0, colors.findIndex((color) => color.value === value)));
  const search = useRef({ text: "", time: 0 });
  return <div className="color-picker-swatches" role="group" aria-label={label}>
    {colors.map((color, index) => <button key={color.value} ref={(element) => { refs.current[index] = element; }} type="button"
      className="color-picker-swatch" style={{ backgroundColor: color.value }} title={`${color.name} · ${color.value.toUpperCase()}`}
      tabIndex={active === index ? 0 : -1} onFocus={() => setActive(index)}
      aria-label={t("{0} {1}", [color.name, color.value.toUpperCase()])} aria-pressed={value === color.value}
      onClick={() => onApply(color.value)} onKeyDown={(event) => {
        const offsets = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 6, ArrowUp: -6 };
        let next = event.key === "Home" ? 0 : event.key === "End" ? colors.length - 1 : index + (offsets[event.key] ?? 0);
        if (!(event.key in offsets) && event.key !== "Home" && event.key !== "End") {
          if (event.key.length !== 1 || event.key === " " || event.ctrlKey || event.metaKey || event.altKey) return;
          const time = Date.now(); search.current = { text: (time - search.current.time < 600 ? search.current.text : "") + event.key.toLowerCase(), time };
          next = colors.findIndex((candidate) => candidate.name.toLowerCase().startsWith(search.current.text));
          if (next < 0) return;
        }
        event.preventDefault(); next = (next + colors.length) % colors.length; refs.current[next]?.focus();
      }}>{value === color.value && <CheckmarkRegular aria-hidden="true" />}</button>)}
  </div>;
}

function ColorSession({ value, targetLabel, onApply, onCancel, onInherit, inheritLabel, inherited, pickingRef, allowAutomatic, automatic }) {
  useUILanguage();
  const [advanced, setAdvanced] = useState(false);
  const [hex, setHex] = useState(value);
  const [hsv, setHsv] = useState(() => hexToHsv(value));
  const [rgb, setRgb] = useState(() => hexToRgb(value).map(String));
  const [recent] = useState(readRecentColors);
  const [picking, setPicking] = useState(false);
  const [pickError, setPickError] = useState("");
  const abort = useRef(null);
  const eyedropperRef = useRef(null);
  const backRef = useRef(null);
  const moreRef = useRef(null);
  const valid = normalizeHex(hex) && rgb.every((n) => /^\d{1,3}$/.test(n) && Number(n) <= 255);
  const color = hsvToHex(hsv);
  useEffect(() => () => abort.current?.abort(), []);
  const updateColor = (next) => {
    setHex(next); setRgb(hexToRgb(next).map(String));
    const nextHsv = hexToHsv(next);
    setHsv((current) => ({ ...nextHsv, h: nextHsv.s ? nextHsv.h : current.h }));
  };
  const updateHsv = (next) => { setHsv(next); const nextHex = hsvToHex(next); setHex(nextHex); setRgb(hexToRgb(nextHex).map(String)); };
  const apply = (next) => {
    try { localStorage.setItem(RECENTS_KEY, JSON.stringify(addRecentColor(readRecentColors(), next))); } catch { /* A cor continua utilizável sem armazenamento local. */ }
    onApply(next);
  };
  const pickColor = async () => {
    if (picking || typeof window.EyeDropper !== "function") return;
    abort.current = new AbortController(); pickingRef.current = true; setPicking(true); setPickError("");
    try {
      const result = await new window.EyeDropper().open({ signal: abort.current.signal });
      if (!abort.current.signal.aborted) updateColor(result.sRGBHex);
    } catch (error) { if (error.name !== "AbortError") setPickError(t("Não foi possível capturar a cor. Tente novamente.")); }
    finally { pickingRef.current = false; setPicking(false); requestAnimationFrame(() => eyedropperRef.current?.focus()); }
  };
  return <div className="color-picker-session" onKeyDown={(event) => {
    if (event.key === "Enter" && advanced && event.target.tagName === "INPUT") {
      event.preventDefault(); event.stopPropagation(); if (valid && !picking) apply(normalizeHex(hex));
    }
  }}>
    {!advanced ? <>
      <Popover.Title className="color-picker-title">{targetLabel}</Popover.Title>
      {onInherit && <button type="button" className="color-picker-action" onClick={onInherit}><LinkMultipleRegular />{inheritLabel}{inherited && <CheckmarkRegular className="color-picker-end" />}</button>}
      {allowAutomatic && <button type="button" className="color-picker-action" onClick={() => onApply('auto')}>{t("Automática")}{automatic && <CheckmarkRegular className="color-picker-end" />}</button>}
      <Swatches colors={PALETTE.map(({ value, hue, tone }) => ({ value, name: paletteColorName(hue, tone) }))} label={t("Cores predefinidas")} value={inherited ? null : value} onApply={apply} />
      <div className="color-picker-label">{t("Neutros")}</div>
      <Swatches colors={NEUTRALS.map((color) => ({ ...color, name: t(color.name) }))} label={t("Cores neutras")} value={inherited ? null : value} onApply={apply} />
      {recent.length > 0 && <><div className="color-picker-label color-picker-divider">{t("Recentes")}</div><Swatches colors={recent.map((c) => ({ value: c, name: t("Recente") }))} label={t("Cores recentes")} value={inherited ? null : value} onApply={apply} /></>}
      <button ref={moreRef} type="button" className="color-picker-action color-picker-more" onClick={() => { setAdvanced(true); requestAnimationFrame(() => backRef.current?.focus()); }}>{t("Mais cores…")}<ChevronRightRegular className="color-picker-end" /></button>
    </> : <>
      <div className="color-picker-heading"><button ref={backRef} type="button" className="color-picker-back" onClick={() => { setAdvanced(false); requestAnimationFrame(() => moreRef.current?.focus()); }}><ArrowLeftRegular />{t("Voltar")}</button><Popover.Title>{targetLabel}</Popover.Title></div>
      <div className="color-picker-spectrum" style={{ backgroundColor: hsvToHex({ h: hsv.h, s: 1, v: 1 }) }} role="group" tabIndex={0} aria-label={t("Espectro: esquerda e direita ajustam saturação; cima e baixo ajustam luminosidade")}
        onKeyDown={(event) => { const step = event.shiftKey ? 0.1 : 0.01; if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return; event.preventDefault(); updateHsv({ ...hsv, s: Math.max(0, Math.min(1, hsv.s + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0))), v: Math.max(0, Math.min(1, hsv.v + (event.key === "ArrowUp" ? step : event.key === "ArrowDown" ? -step : 0))) }); }}
        onPointerDown={(event) => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); const r = event.currentTarget.getBoundingClientRect(); updateHsv({ ...hsv, s: Math.max(0, Math.min(1, (event.clientX - r.left) / r.width)), v: 1 - Math.max(0, Math.min(1, (event.clientY - r.top) / r.height)) }); }}
        onPointerMove={(event) => { if (!event.currentTarget.hasPointerCapture(event.pointerId)) return; const r = event.currentTarget.getBoundingClientRect(); updateHsv({ ...hsv, s: Math.max(0, Math.min(1, (event.clientX - r.left) / r.width)), v: 1 - Math.max(0, Math.min(1, (event.clientY - r.top) / r.height)) }); }}>
        <span className="color-picker-cursor" style={{ left: `clamp(7px, ${hsv.s * 100}%, calc(100% - 7px))`, top: `clamp(7px, ${(1 - hsv.v) * 100}%, calc(100% - 7px))` }} />
      </div>
      <label className="color-picker-hue"><input aria-label={t("Matiz")} type="range" min="0" max="359" value={hsv.h} onChange={(event) => updateHsv({ ...hsv, h: Number(event.target.value) })} /></label>
      <div className="color-picker-values"><label>HEX<input aria-label="HEX" value={hex} spellCheck={false} aria-invalid={!normalizeHex(hex)} onChange={(event) => { const raw = event.target.value; setHex(raw); const normalized = normalizeHex(raw); if (normalized) { const next = hexToHsv(normalized); setHsv((current) => ({ ...next, h: next.s ? next.h : current.h })); setRgb(hexToRgb(normalized).map(String)); } }} /></label>
        <button ref={eyedropperRef} type="button" className="color-picker-eyedropper" aria-label={t("Conta-gotas")} title={typeof window.EyeDropper === "function" ? t("Capturar uma cor da tela") : t("Conta-gotas indisponível neste navegador")} aria-disabled={picking || typeof window.EyeDropper !== "function"} onClick={pickColor}><EyedropperRegular />{t("Conta-gotas")}</button>
      </div>
      <div className="color-picker-rgb">{["R", "G", "B"].map((channel, index) => <label key={channel}>{channel}<input aria-label={channel} type="number" min="0" max="255" step="1" value={rgb[index]} aria-invalid={!/^\d{1,3}$/.test(rgb[index]) || Number(rgb[index]) > 255} onChange={(event) => {
        const next = rgb.map((v, i) => i === index ? event.target.value : v); setRgb(next);
        if (next.every((v) => /^\d{1,3}$/.test(v) && Number(v) <= 255)) { const nextHex = rgbToHex(next.map(Number)); setHex(nextHex); const nextHsv = hexToHsv(nextHex); setHsv((current) => ({ ...nextHsv, h: nextHsv.s ? nextHsv.h : current.h })); }
      }} /></label>)}</div>
      {!valid && <p role="alert" className="color-picker-error">{t("Use HEX com 3 ou 6 dígitos e RGB de 0 a 255.")}</p>}
      {pickError && <p role="alert" className="color-picker-error">{pickError}</p>}
      <div className="color-picker-preview"><div><span>{t("Atual")}</span><strong style={{ color: value }}>Aa</strong></div><div><span>{t("Nova")}</span><strong style={{ color }} aria-label={!valid ? t("Última cor válida; cor digitada inválida") : undefined}>Aa</strong></div></div>
      <div className="color-picker-footer"><Button onClick={onCancel}>{t("Cancelar")}</Button><Button variant="primary" disabled={!valid || picking} onClick={() => apply(normalizeHex(hex))}>{t("Aplicar")}</Button></div>
    </>}
  </div>;
}

export function ColorPicker({ value, onChange, label = t("Cor"), targetLabel = label, disabled = false, inherited = false, onInherit, inheritLabel = t("Do estilo"), restoreFocus = true, appearance = "swatch", allowAutomatic = false }) {
  useUILanguage();
  const [open, setOpen] = useState(false);
  const pickingRef = useRef(false);
  const appliedRef = useRef(false);
  const color = normalizeHex(value) || "#000000";
  return <Popover.Root open={open} onOpenChange={(next, details) => { if (pickingRef.current) { details.cancel(); return; } if (next) appliedRef.current = false; setOpen(next); }} modal={false}>
    <Popover.Trigger className={`font-color-well color-picker-trigger${appearance === "text" ? " color-picker-trigger--text" : ""}`} aria-label={label} title={inherited ? t("{0}: herdada", [label]) : value === "auto" ? t("Cor automática") : label} disabled={disabled}>
      {appearance === "text" ? <span className="color-picker-text-sample" aria-hidden="true">
        <span className="color-picker-letter">A</span>
        <span className="color-picker-ink" style={{ backgroundColor: color }} />
      </span> : <><span className="font-color-preview" style={{ backgroundColor: color }} aria-hidden="true" /><span className="font-color-value">{inherited ? t("Herdado") : value === "auto" ? t("Automática") : color.toUpperCase()}</span></>}
      <ChevronDownRegular aria-hidden="true" />
    </Popover.Trigger>
    <Popover.Portal><Popover.Positioner className="color-picker-positioner" side="bottom" align="end" sideOffset={6} collisionPadding={12}>
      <Popover.Popup className="color-picker-popup" aria-label={label} finalFocus={() => !appliedRef.current || restoreFocus}>
        {open && <ColorSession allowAutomatic={allowAutomatic} automatic={value === "auto" && !inherited} pickingRef={pickingRef} value={color} targetLabel={targetLabel} inherited={inherited} inheritLabel={inheritLabel} onCancel={() => setOpen(false)} onApply={(next) => { appliedRef.current = true; setOpen(false); onChange(next); }} onInherit={onInherit ? () => { appliedRef.current = true; setOpen(false); onInherit(); } : undefined} />}
      </Popover.Popup>
    </Popover.Positioner></Popover.Portal>
  </Popover.Root>;
}

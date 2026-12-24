import { useEffect, useRef, useState } from "react";
import { MapScene } from "./MapScene.jsx";

const THEMES = [
  ["archiv", "Archiv"],
  ["karte", "Karte"],
  ["klar", "Klar"],
];

const SKIES = [
  ["solar", "Sonnensystem", "Solar System"],
  ["alpha", "Alpha Centauri", "Alpha Centauri"],
  ["trappist", "TRAPPIST-1", "TRAPPIST-1"],
  ["milky", "Milchstraße", "Milky Way"],
];

const COPY = {
  de: {
    sub: "Welche Datei ruft welche auf",
    project: "Projekt",
    open: "Ordner öffnen",
    reread: "Karte neu lesen",
    emptyTitle: "Öffne einen Projektordner.",
    emptyBody: "JPH-Trace legt die Dateien in den Raum und zeigt, welche Datei welche aufruft.",
    pickTitle: "Eine Datei anklicken",
    pickBody: "Dann steht hier, wie die Datei heißt und was du damit machen kannst.",
    noFolder: "Noch kein Ordner",
    openFirst: "Oben auf Ordner öffnen.",
    first: "Zuerst öffnen",
    noExt: "ohne Endung",
    entry: "diese Datei zuerst öffnen",
    does: "Was die Datei tut",
    doesHint: "Kurze Zusammenfassung",
    reading: "Liest die Datei…",
    check: "Fehler prüfen",
    checkHint: "Fehler, Sicherheit, Code",
    search: "Datei suchen",
    errors: "Fehler",
    security: "Sicherheit",
    codePart: "Code",
    settings: "Einstellungen",
    language: "Language",
    design: "Design",
    checking: "Prüft die Datei…",
    show: "Inhalt zeigen",
    hide: "Inhalt zuklappen",
    showHint: "Der Text der Datei",
    calls: "Ruft auf",
    calledBy: "Wird aufgerufen von",
    none: "keine",
    summary: "Was die Datei tut",
    review: "Prüfung",
    sky: "Sonnensystem",
    failOpen: "Der Ordner ging nicht auf.",
    failFile: "Die Datei ging nicht auf.",
    failAsk: "Das geht gerade nicht.",
  },
  en: {
    sub: "Which file calls which",
    project: "Project",
    open: "Open folder",
    reread: "Read the map again",
    emptyTitle: "Open a project folder.",
    emptyBody: "JPH-Trace puts the files in space and shows which file calls which.",
    pickTitle: "Click a file",
    pickBody: "Then this side shows the name and what you can do with it.",
    noFolder: "No folder yet",
    openFirst: "Use Open folder at the top.",
    first: "Open first",
    noExt: "no extension",
    entry: "open this file first",
    does: "What the file does",
    doesHint: "A short summary",
    reading: "Reading the file…",
    check: "Check for errors",
    checkHint: "Errors, security, code",
    search: "Find a file",
    errors: "Errors",
    security: "Security",
    codePart: "Code",
    settings: "Settings",
    language: "Language",
    design: "Design",
    checking: "Checking the file…",
    show: "Show the file",
    hide: "Hide the file",
    showHint: "The text of the file",
    calls: "Calls",
    calledBy: "Called by",
    none: "none",
    summary: "What the file does",
    review: "Check",
    sky: "Solar System",
    failOpen: "The folder did not open.",
    failFile: "The file did not open.",
    failAsk: "That does not work right now.",
  },
};

function plain(text) {
  return text
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\*\*/g, "")
    .replace(/`/g, "")
    .replace(/^\s*[-*]\s+/gm, "")
    .trim();
}

function reviewBlocks(text, lang) {
  const heads = lang === "en" ? ["Errors", "Security", "Code"] : ["Fehler", "Sicherheit", "Code"];
  const found = heads
    .map((head) => {
      const match = text.match(new RegExp("(?:^|\\n)\\s*" + head + "\\s*:?\\s*", "i"));
      return match ? { head, index: match.index, size: match[0].length } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.index - b.index);
  if (found.length < 2) return null;
  return found.map((part, index) => {
    const end = found[index + 1] ? found[index + 1].index : text.length;
    return { head: part.head, body: text.slice(part.index + part.size, end).trim() };
  });
}

export function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem("jph-trace-theme") || "archiv");
  const [lang, setLang] = useState(() => localStorage.getItem("jph-trace-lang") || "de");
  const [sky, setSky] = useState(() => localStorage.getItem("jph-trace-sky") || "solar");
  const [skyOpen, setSkyOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsRef = useRef(null);
  const [root, setRoot] = useState("");
  const [map, setMap] = useState(null);
  const [selected, setSelected] = useState("");
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [showCode, setShowCode] = useState(false);
  const [busy, setBusy] = useState("");
  const [query, setQuery] = useState("");
  const t = COPY[lang] || COPY.de;

  useEffect(() => {
    fetch("/api/current")
      .then((response) => response.json())
      .then((data) => {
        if (!data.map) return;
        setRoot(data.root);
        setMap(data.map);
      });
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    function close(event) {
      if (!settingsRef.current?.contains(event.target)) setSettingsOpen(false);
    }
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [settingsOpen]);

  function chooseLang(next) {
    setLang(next);
    localStorage.setItem("jph-trace-lang", next);
  }

  function chooseTheme(next) {
    setTheme(next);
    localStorage.setItem("jph-trace-theme", next);
  }

  function chooseSky(next) {
    setSky(next);
    localStorage.setItem("jph-trace-sky", next);
    setSkyOpen(false);
  }

  async function openFolder(rebuild) {
    setBusy("open");
    setNote("");
    const response = await fetch("/api/open", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rebuild: Boolean(rebuild), path: rebuild ? root : undefined }),
    });
    const data = await response.json();
    setBusy("");
    if (data.cancelled) return;
    if (!response.ok) {
      setNote(data.error || t.failOpen);
      return;
    }
    setRoot(data.root);
    setMap(data.map);
    setSelected("");
    setText("");
    setShowCode(false);
    setQuery("");
  }

  async function pick(filePath) {
    setSelected(filePath);
    setNote("");
    setNoteTitle("");
    setShowCode(false);
    const response = await fetch("/api/file?path=" + encodeURIComponent(filePath));
    const data = await response.json();
    setText(response.ok ? data.text : data.error || t.failFile);
  }

  async function ask(kind) {
    if (!selected || !map) return;
    const calls = map.edges.filter((edge) => edge.from === selected).map((edge) => edge.to);
    const calledBy = map.edges.filter((edge) => edge.to === selected).map((edge) => edge.from);
    setBusy(kind);
    setNote("");
    setNoteTitle(kind === "review" ? t.review : t.summary);
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: selected, kind, lang, calls, calledBy }),
    });
    const data = await response.json();
    setBusy("");
    setNote(response.ok ? plain(data.text) : data.error || t.failAsk);
  }

  const current = map?.files?.find((file) => file.path === selected);
  const folderName = root ? root.split("/").filter(Boolean).at(-1) : "";
  const calls = map && selected ? map.edges.filter((edge) => edge.from === selected).map((edge) => edge.to) : [];
  const calledBy = map && selected ? map.edges.filter((edge) => edge.to === selected).map((edge) => edge.from) : [];
  const skyLabel = SKIES.find(([id]) => id === sky);
  const hits =
    map && query.trim()
      ? map.files.filter((file) => file.name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 8)
      : [];

  return (
    <div className={"app theme-" + theme}>
      <header>
        <div>
          <p className="mark">JPH-Trace</p>
          <p className="sub">{folderName ? t.project + " " + folderName : t.sub}</p>
        </div>
        <button type="button" onClick={() => openFolder(false)} disabled={busy === "open"}>
          {t.open}
        </button>
        {map ? (
          <button type="button" onClick={() => openFolder(true)}>
            {t.reread}
          </button>
        ) : null}
        {map ? (
          <div className="search">
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t.search}
              aria-label={t.search}
            />
            {hits.length ? (
              <div className="search-list">
                {hits.map((file) => (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => {
                      pick(file.path);
                      setQuery("");
                    }}
                  >
                    {file.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        <div className="settings" ref={settingsRef}>
          <button
            type="button"
            className={"gear" + (settingsOpen ? " on" : "")}
            aria-label={t.settings}
            aria-expanded={settingsOpen}
            onClick={() => setSettingsOpen((open) => !open)}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                fill="currentColor"
                d="M19.4 13.5c.04-.33.06-.66.06-1s-.02-.67-.06-1l2.1-1.65a.5.5 0 0 0 .12-.64l-2-3.46a.5.5 0 0 0-.6-.22l-2.49 1a7.3 7.3 0 0 0-1.73-1L14.5 2.4a.5.5 0 0 0-.5-.4h-4a.5.5 0 0 0-.5.4L9.2 4.98a7.3 7.3 0 0 0-1.73 1l-2.49-1a.5.5 0 0 0-.6.22l-2 3.46a.5.5 0 0 0 .12.64L4.6 11.5c-.04.33-.06.66-.06 1s.02.67.06 1L2.5 15.15a.5.5 0 0 0-.12.64l2 3.46c.14.24.43.34.68.22l2.49-1c.52.4 1.1.73 1.73 1l.3 2.58c.05.28.27.4.5.4h4c.23 0 .45-.12.5-.4l.3-2.58c.63-.27 1.21-.6 1.73-1l2.49 1c.25.12.54.02.68-.22l2-3.46a.5.5 0 0 0-.12-.64L19.4 13.5ZM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7Z"
              />
            </svg>
          </button>
          {settingsOpen ? (
            <div className="settings-menu">
              <p>{t.language}</p>
              <div className="settings-row">
                <button type="button" className={lang === "de" ? "on" : ""} onClick={() => chooseLang("de")}>
                  Deutsch
                </button>
                <button type="button" className={lang === "en" ? "on" : ""} onClick={() => chooseLang("en")}>
                  English
                </button>
              </div>
              <p>{t.design}</p>
              <div className="settings-row">
                {THEMES.map(([id, label]) => (
                  <button key={id} type="button" className={theme === id ? "on" : ""} onClick={() => chooseTheme(id)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </header>
      <main>
        <section className="stage">
          {map ? (
            <>
              <MapScene map={map} selected={selected} onPick={pick} sky={sky} />
              <div className="sky">
                <button type="button" onClick={() => setSkyOpen((open) => !open)}>
                  {skyLabel ? skyLabel[lang === "en" ? 2 : 1] : sky}
                </button>
                {skyOpen ? (
                  <div className="sky-list">
                    {SKIES.map(([id, de, en]) => (
                      <button key={id} type="button" className={sky === id ? "on" : ""} onClick={() => chooseSky(id)}>
                        {lang === "en" ? en : de}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </>
          ) : (
            <div className="empty-stage">
              <p>{t.emptyTitle}</p>
              <p>{t.emptyBody}</p>
            </div>
          )}
        </section>
        <aside>
          {current ? (
            <>
              <h1>{current.name}</h1>
              {current.path !== current.name ? <p className="meta">{current.path}</p> : null}
              {current.path === map.entry ? <p className="meta">{t.entry}</p> : null}
              <div className="links">
                <p>
                  {t.calls}:{" "}
                  {calls.length
                    ? calls.map((path) => (
                        <button key={path} type="button" onClick={() => pick(path)}>
                          {path.split("/").at(-1)}
                        </button>
                      ))
                    : t.none}
                </p>
                <p>
                  {t.calledBy}:{" "}
                  {calledBy.length
                    ? calledBy.map((path) => (
                        <button key={path} type="button" onClick={() => pick(path)}>
                          {path.split("/").at(-1)}
                        </button>
                      ))
                    : t.none}
                </p>
              </div>
              <div className="actions">
                <button type="button" onClick={() => ask("summary")} disabled={Boolean(busy)}>
                  <strong>{busy === "summary" ? t.reading : t.does}</strong>
                  <span>{t.doesHint}</span>
                </button>
                <button type="button" onClick={() => ask("review")} disabled={Boolean(busy)}>
                  <strong>{busy === "review" ? t.checking : t.check}</strong>
                  <span>{t.checkHint}</span>
                </button>
                <button type="button" onClick={() => setShowCode((open) => !open)}>
                  <strong>{showCode ? t.hide : t.show}</strong>
                  <span>{t.showHint}</span>
                </button>
              </div>
              {note ? (
                <section className="note">
                  <h2>{noteTitle}</h2>
                  {noteTitle === t.review && reviewBlocks(note, lang)
                    ? reviewBlocks(note, lang).map((block) => (
                        <div key={block.head} className="note-block">
                          <h3>{block.head}</h3>
                          {block.body.split(/\n+/).map((line) => (
                            <p key={line}>{line}</p>
                          ))}
                        </div>
                      ))
                    : note.split(/\n{2,}/).map((paragraph) => (
                        <p key={paragraph}>{paragraph}</p>
                      ))}
                </section>
              ) : null}
              {showCode ? <pre className="code">{text}</pre> : null}
            </>
          ) : (
            <div className="help">
              <h1>{map ? t.pickTitle : t.noFolder}</h1>
              <p>{map ? t.pickBody : t.openFirst}</p>
              {map?.entry ? (
                <p>
                  {t.first}: {map.entry}
                </p>
              ) : null}
            </div>
          )}
        </aside>
      </main>
    </div>
  );
}

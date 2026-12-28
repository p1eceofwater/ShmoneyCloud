import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  Activity, Album, ArrowDownToLine, AudioLines, BarChart3, ChevronDown, Cloud, Disc3, ExternalLink,
  Heart, Home, Library, ListMusic, MoreHorizontal, Music2,
  Pause, Play, Plus, Radio, Search, Settings2, Shuffle, SkipBack, SkipForward,
  SlidersHorizontal, Sparkles, Volume2, Waves, X
} from "lucide-react";
import "./styles.css";

type Track = { id: string; path: string; title: string; artist: string; album: string; extension: string; source: string };
type Page = "Home" | "Shmoney Sound" | "Discover" | "Services" | "Mood Wave" | "Shmoney Radio" | "Library" | "Playlists" | "Artists" | "Albums" | "History" | "Favorites" | "Statistics" | "Settings";

const nav: { label: Page; icon: React.ElementType; group: string }[] = [
  { label: "Home", icon: Home, group: "MAIN" },
  { label: "Shmoney Sound", icon: Sparkles, group: "MAIN" },
  { label: "Discover", icon: Search, group: "MAIN" },
  { label: "Services", icon: Cloud, group: "MAIN" },
  { label: "Mood Wave", icon: Waves, group: "SOUND SYSTEM" },
  { label: "Shmoney Radio", icon: Radio, group: "SOUND SYSTEM" },
  { label: "Library", icon: Library, group: "YOUR SPACE" },
  { label: "Playlists", icon: ListMusic, group: "YOUR SPACE" },
  { label: "Artists", icon: Music2, group: "YOUR SPACE" },
  { label: "Albums", icon: Album, group: "YOUR SPACE" },
  { label: "History", icon: Activity, group: "YOUR SPACE" },
  { label: "Favorites", icon: Heart, group: "YOUR SPACE" },
  { label: "Statistics", icon: BarChart3, group: "YOUR SPACE" },
  { label: "Settings", icon: Settings2, group: "SYSTEM" },
];

const roster = [
  { name: "ROCKET", role: "CORE ARTIST", desc: "A central voice of the Shmoney Sound circle.", art: "rocket" },
  { name: "LILDRUGHILL", role: "CORE ARTIST", desc: "Part of the crew’s defining sound and collaborations.", art: "hill" },
  { name: "FRESCO", role: "CORE ARTIST", desc: "One of the key artists shaping the Shmoney sound.", art: "fresco" },
  { name: "SHOWBIZ SCHOOL", role: "FOUNDER", desc: "Founder of the Shmoney Sound studio.", art: "showbiz" },
];
const moods = ["Dark", "Melancholic", "Aggressive", "Energetic", "Dreamy", "Nostalgic", "Night Drive", "Lonely", "Romantic", "Chill", "Focus", "Underground", "Euphoric"];
const waveHeights = Array.from({ length: 64 }, (_, i) => 12 + Math.abs(Math.sin(i * 0.39) * Math.cos(i * 0.11)) * (i % 7 === 0 ? 72 : 44));

function App() {
  const [page, setPage] = useState<Page>("Home");
  const [tracks, setTracks] = useState<Track[]>([]);
  const [current, setCurrent] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const [query, setQuery] = useState("");
  const [mood, setMood] = useState("Night Drive");
  const [volume, setVolume] = useState(72);
  const [notice, setNotice] = useState("");
  const [isTauri] = useState(() => Boolean((window as Window & { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__));

  const filteredTracks = useMemo(() => tracks.filter(t => `${t.title} ${t.artist} ${t.album}`.toLowerCase().includes(query.toLowerCase())), [tracks, query]);
  useEffect(() => { if (isTauri) void refreshLibrary(); }, [isTauri]);
  async function refreshLibrary() {
    try { setTracks(await invoke<Track[]>("get_library")); }
    catch (e) { setNotice(`Library error: ${String(e)}`); }
  }
  async function importFolder() {
    if (!isTauri) { setNotice("Import folders from the installed desktop app."); return; }
    const selected = await open({ directory: true, multiple: false, title: "Choose your music folder" });
    if (typeof selected !== "string") return;
    try {
      const count = await invoke<number>("scan_music_folder", { folder: selected });
      await refreshLibrary(); setNotice(`Indexed ${count} audio files`);
    } catch (e) { setNotice(String(e)); }
  }
  async function play(track: Track) {
    if (!isTauri) { setNotice("Audio playback is available in the Windows desktop build."); return; }
    try { await invoke("play_track", { path: track.path }); setCurrent(track); setPlaying(true); }
    catch (e) { setNotice(String(e)); }
  }
  async function togglePlayback() {
    if (!current) { if (tracks[0]) await play(tracks[0]); return; }
    try { await invoke("player_action", { action: playing ? "pause" : "resume" }); setPlaying(!playing); }
    catch (e) { setNotice(String(e)); }
  }
  async function changeVolume(value: number) {
    setVolume(value);
    if (isTauri) try { await invoke("set_volume", { volume: value / 100 }); } catch { /* no active output yet */ }
  }

  async function openProvider(provider: "vk" | "soundcloud") {
    const url = provider === "vk" ? "https://vk.com/music" : "https://soundcloud.com";
    try {
      if (isTauri) {
        // Use the user's normal browser profile for provider sign-in.
        // This avoids embedded-WebView login restrictions and popup blocking.
        await openUrl(url);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch (error) {
      setNotice(`Не удалось открыть сервис в браузере: ${String(error)}`);
    }
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><span>S</span><i /></div><div><div className="brand-name">SHMONEY<span>CLOUD</span></div><div className="brand-sub">SOUND HAS A HOME</div></div></div>
      <div className="side-scroll">
        {(["MAIN", "SOUND SYSTEM", "YOUR SPACE", "SYSTEM"] as const).map(group => <section className="nav-group" key={group}>
          <div className="nav-heading">{group}</div>
          {nav.filter(n => n.group === group).map(item => <button key={item.label} className={`nav-item ${page === item.label ? "active" : ""}`} onClick={() => setPage(item.label)}><item.icon size={17} strokeWidth={1.8}/><span>{item.label}</span>{item.label === "Shmoney Sound" && <span className="nav-dot"/>}</button>)}
        </section>)}
      </div>
      <div className="sidebar-bottom"><div className="source-status"><span className="status-dot"/><div><b>LOCAL LIBRARY</b><small>{tracks.length} TRACKS INDEXED</small></div><ChevronDown size={14}/></div><div className="sidebar-foot">INDEPENDENT SOUND. ONE PLACE.</div></div>
    </aside>

    <main className="main-area">
      <header className="topbar"><div className="crumb">SHMONEY SOUND <span>/</span> {page.toUpperCase()}</div><div className="top-actions"><label className="search-box"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search your sound..."/><kbd>CTRL K</kbd></label><button className="icon-btn" title="Settings" onClick={() => setPage("Settings")}><SlidersHorizontal size={17}/></button><div className="avatar">SC</div></div></header>
      <div className="content-scroll">
        {notice && <div className="notice"><span>{notice}</span><button onClick={() => setNotice("")}><X size={14}/></button></div>}
        {page === "Home" && <HomePage tracks={tracks} onPage={setPage} onPlay={play} />}
        {page === "Shmoney Sound" && <ShmoneyPage />}
        {page === "Services" && <ServicesPage onOpen={openProvider} />}
        {page === "Library" && <LibraryPage tracks={filteredTracks} onImport={importFolder} onPlay={play} />}
        {page === "Mood Wave" && <MoodPage mood={mood} setMood={setMood} onPlay={() => tracks[0] && play(tracks[0])} tracks={tracks} />}
        {page === "Shmoney Radio" && <RadioPage mood={mood} setMood={setMood} tracks={tracks} onPlay={() => tracks[0] && play(tracks[0])} />}
        {page === "Discover" && <LibraryPage tracks={filteredTracks} onImport={importFolder} onPlay={play} title="Discover" />}
        {!["Home", "Shmoney Sound", "Library", "Mood Wave", "Shmoney Radio", "Discover", "Services"].includes(page) && <PlaceholderPage page={page} onImport={importFolder} />}
      </div>
    </main>

    <footer className="player-bar">
      <div className="now-playing"><div className="mini-art"><Disc3 size={24}/></div><div className="track-meta"><b>{current?.title ?? "Nothing playing yet"}</b><span>{current?.artist || "Choose a track from your library"}</span></div><button className="player-heart" title="Favorite"><Heart size={16}/></button></div>
      <div className="transport"><div className="transport-buttons"><button className="subtle-control" title="Shuffle"><Shuffle size={15}/></button><button className="subtle-control" title="Previous"><SkipBack size={17}/></button><button className="play-control" onClick={togglePlayback} title={playing ? "Pause" : "Play"}>{playing ? <Pause size={17} fill="currentColor"/> : <Play size={17} fill="currentColor"/>}</button><button className="subtle-control" title="Next"><SkipForward size={17}/></button><button className="subtle-control" title="Repeat"><MoreHorizontal size={17}/></button></div><div className="timeline"><span>0:00</span><div className="timeline-track"><i/></div><span>--:--</span></div></div>
      <div className="player-right"><button className="subtle-control" title="Queue"><ListMusic size={17}/></button><button className="subtle-control" title="Visualizer"><AudioLines size={17}/></button><Volume2 size={16}/><input className="volume" type="range" min="0" max="100" value={volume} onChange={e => void changeVolume(Number(e.target.value))}/></div>
    </footer>
  </div>;
}

function SectionTitle({ eyebrow, title, action }: { eyebrow: string; title: string; action?: React.ReactNode }) {
  return <div className="section-title"><div><div className="eyebrow">{eyebrow}</div><h2>{title}</h2></div>{action}</div>;
}
function HomePage({ tracks, onPage, onPlay }: { tracks: Track[]; onPage: (p: Page) => void; onPlay: (t: Track) => void }) {
  return <>
    <section className="hero-banner"><div className="hero-grain"/><div className="hero-copy"><div className="hero-kicker"><span/> THE UNDERGROUND FREQUENCY</div><div className="hero-title">SOUND<br/><em>WITHOUT</em><br/>PERMISSION.</div><p>A digital home for the Shmoney Sound universe.<br/>Your library. Your frequency. Your rules.</p><button className="primary-btn" onClick={() => onPage("Shmoney Sound")}>ENTER SHMONEY SOUND <span>↗</span></button></div><div className="hero-graphic"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="hero-sigil">S<span>/</span>S</div><div className="hero-vertical">SHMONEY SOUND — EST. IN THE UNDERGROUND</div><div className="hero-index">001 — 013</div></div><div className="hero-label">INDEPENDENT<br/>BY DESIGN</div></section>
    <section className="quick-stats"><div><span>YOUR LIBRARY</span><b>{tracks.length.toString().padStart(2, "0")} <small>TRACKS</small></b></div><div><span>YOUR FREQUENCY</span><b>— <small>MOOD</small></b></div><div><span>AVAILABLE SOURCES</span><b>03 <small>LOCAL + WEB</small></b></div><div className="stat-note">BUILT FOR THE SOUND<br/><strong>NOT THE ALGORITHM.</strong></div></section>
    <section className="content-section"><SectionTitle eyebrow="THE INNER CIRCLE" title="Shmoney Sound" action={<button className="text-btn" onClick={() => onPage("Shmoney Sound")}>VIEW THE COLLECTIVE ↗</button>}/><div className="artist-grid">{roster.map((a, i) => <button className="artist-card" key={a.name} onClick={() => onPage("Shmoney Sound")}><div className={`artist-art art-${a.art}`}><span>0{i + 1}</span><b>{a.name.split(" ").map(w => w[0]).join("")}</b><i/></div><div className="artist-info"><b>{a.name}</b><span>{a.role}</span></div></button>)}</div></section>
    <section className="content-section lower-grid"><div><SectionTitle eyebrow="LOCAL FILES" title="Recently added" action={<button className="text-btn" onClick={() => onPage("Library")}>OPEN LIBRARY ↗</button>}/>{tracks.length ? tracks.slice(0, 4).map(t => <TrackRow key={t.id} track={t} onPlay={onPlay}/>) : <div className="empty-panel"><Music2 size={22}/><b>Your sound starts here.</b><span>Import a folder to build your local library.</span><button className="outline-btn" onClick={() => onPage("Library")}>OPEN LIBRARY</button></div>}</div><div className="mood-teaser"><div className="eyebrow">DISCOVER BY FEELING</div><h3>Find your<br/><em>frequency.</em></h3><div className="teaser-wave">{waveHeights.slice(0, 36).map((h, i) => <i key={i} style={{ height: `${h}%` }}/>)}</div><button className="text-btn" onClick={() => onPage("Mood Wave")}>OPEN MOOD WAVE ↗</button></div></section>
  </>;
}
function ShmoneyPage() {
  return <><div className="page-hero collective-hero"><div className="eyebrow">THE FOUNDATION / THE FREQUENCY</div><h1>SHMONEY<br/><em>SOUND.</em></h1><p>An independent creative circle and studio connected by a distinct underground trap sound. This catalogue separates confirmed core artists from wider collaborators.</p><div className="hero-stamp">SS<br/><small>COLLECTIVE ARCHIVE</small></div></div><section className="content-section"><SectionTitle eyebrow="CONFIRMED CORE ARTISTS" title="The inner circle"/><div className="artist-grid large">{roster.map((a, i) => <div className="artist-card static" key={a.name}><div className={`artist-art art-${a.art}`}><span>0{i + 1}</span><b>{a.name.split(" ").map(w => w[0]).join("")}</b><i/></div><div className="artist-info"><b>{a.name}</b><span>{a.role}</span><p>{a.desc}</p></div></div>)}</div></section><section className="content-section"><SectionTitle eyebrow="ARCHIVE / VERIFIED RELEASES" title="Projects & milestones"/><div className="release-list"><div className="release-row"><div className="release-year">2019</div><div className="release-cover cover-one">SS<span>02</span></div><div className="release-info"><b>SWAG SEASON 2</b><span>ROCKET · MIXTAPE · 2019</span><small>Featuring LILDRUGHILL, Showbiz School, FRESCO and cholodemora.</small></div><span className="verified">VERIFIED</span></div><div className="release-row"><div className="release-year">2021</div><div className="release-cover cover-two">CA<span>01</span></div><div className="release-info"><b>CHRONIC AFFECT</b><span>SHOWBIZ SCHOOL · EP · 2021</span><small>Debut EP with features from Rocket, Fresco and Lildrughill.</small></div><span className="verified">VERIFIED</span></div></div><div className="source-note">CATALOGUE NOTE — Public sources verify the artists and release references above. Collaborators and festival guests are not automatically treated as members.</div></section></>;
}
function TrackRow({ track, onPlay }: { track: Track; onPlay: (t: Track) => void }) {
  return <div className="track-row"><button className="track-play" onClick={() => onPlay(track)}><Play size={14} fill="currentColor"/></button><div className="track-art"><Disc3 size={18}/></div><div className="track-row-info"><b>{track.title}</b><span>{track.artist || "Unknown artist"}</span></div><span className="source-tag">{track.source.toUpperCase()}</span><span className="track-ext">{track.extension.toUpperCase()}</span></div>;
}
function LibraryPage({ tracks, onImport, onPlay, title = "Your library" }: { tracks: Track[]; onImport: () => void; onPlay: (t: Track) => void; title?: string }) {
  return <><div className="section-title page-heading"><div><div className="eyebrow">YOUR MUSIC / LOCAL COLLECTION</div><h1>{title}</h1><p>One library. Your files. No forced cloud sync.</p></div><button className="primary-btn" onClick={onImport}><Plus size={16}/> IMPORT FOLDER</button></div><div className="library-toolbar"><span>{tracks.length} TRACKS</span><span className="source-tag">LOCAL SOURCE</span><button className="icon-btn"><SlidersHorizontal size={16}/></button></div>{tracks.length ? tracks.map(t => <TrackRow key={t.id} track={t} onPlay={onPlay}/>) : <div className="empty-panel tall"><ArrowDownToLine size={26}/><b>No tracks indexed yet</b><span>Choose a folder containing MP3, FLAC, WAV or OGG files.<br/>Your files stay on this device.</span><button className="primary-btn" onClick={onImport}>IMPORT MUSIC FOLDER</button></div>}</>;
}
function MoodPage({ mood, setMood, onPlay, tracks }: { mood: string; setMood: (m: string) => void; onPlay: () => void; tracks: Track[] }) {
  return <><div className="section-title page-heading"><div><div className="eyebrow">PERSONAL DISCOVERY ENGINE / 01</div><h1>MOOD <em>WAVE</em></h1><p>Build a listening route around a feeling, not a genre.</p></div><span className="beta-tag">LOCAL ENGINE / EARLY ACCESS</span></div><div className="wave-panel"><div className="wave-panel-top"><div><span className="eyebrow">CURRENT FREQUENCY</span><h2>{mood.toUpperCase()}</h2></div><div className="wave-code">MW—0{moods.indexOf(mood) + 1}</div></div><div className="big-wave" role="img" aria-label={`${mood} mood waveform`}>{waveHeights.map((h, i) => <i key={i} style={{ height: `${h}%`, opacity: 0.45 + (i % 5) * 0.1 }}/>)}</div><div className="wave-caption"><span>LOW FREQUENCY</span><span>SHMONEY WAVE / PREVIEW</span><span>HIGH FREQUENCY</span></div><div className="wave-bottom"><div><b>{tracks.length} LOCAL TRACKS</b><span>{tracks.length ? "Ready for mood sorting" : "Import tracks to activate discovery"}</span></div><button className="primary-btn" onClick={onPlay} disabled={!tracks.length}><Play size={15} fill="currentColor"/> PLAY WAVE</button></div></div><section className="content-section"><SectionTitle eyebrow="SELECT YOUR STATE" title="Tune the mood"/><div className="mood-grid">{moods.map(m => <button key={m} className={`mood-chip ${mood === m ? "selected" : ""}`} onClick={() => setMood(m)}>{mood === m && <span/>}{m}</button>)}</div></section><div className="source-note">Mood matching is currently a local-library foundation. Tempo and audio-feature analysis will be added when the audio metadata pipeline is implemented; no tracks are fabricated.</div></>;
}
function RadioPage({ mood, setMood, tracks, onPlay }: { mood: string; setMood: (m: string) => void; tracks: Track[]; onPlay: () => void }) {
  return <><div className="page-hero radio-hero"><div className="eyebrow">TRANSMISSION / ALWAYS IN MOTION</div><h1>SHMONEY<br/><em>RADIO.</em></h1><p>A station shaped by your library. The radio engine activates as your collection grows.</p><div className="radio-disc"><Radio size={50}/><span>LIVE<br/>LOCAL</span></div></div><section className="content-section"><SectionTitle eyebrow="CHOOSE A STATION" title="Your frequency"/><div className="station-grid">{["Shmoney Sound Radio", "Underground Radio", "Dark Trap Radio", "Night Drive Radio", "Personal Radio", "Random Discovery"].map((s, i) => <button key={s} className="station-card" onClick={() => setMood(["Underground", "Dark", "Aggressive", "Night Drive", "Dreamy", "Energetic"][i])}><span>0{i + 1} / STATION</span><b>{s}</b><div className="station-bars">{Array.from({ length: 20 }, (_, j) => <i key={j} style={{ height: `${10 + ((j * 17 + i * 13) % 70)}%` }}/>)}</div></button>)}</div><div className="wave-bottom"><div><b>{tracks.length} TRACKS AVAILABLE</b><span>Selected mood: {mood}</span></div><button className="primary-btn" onClick={onPlay} disabled={!tracks.length}><Play size={15} fill="currentColor"/> START RADIO</button></div></section><div className="source-note">Radio currently starts from the first indexed local track. Cross-source queue mixing and non-repeating recommendations require source adapters and are not represented as complete.</div></>;
}
function ServicesPage({ onOpen }: { onOpen: (provider: "vk" | "soundcloud") => void }) {
  return <>
    <div className="section-title page-heading"><div><div className="eyebrow">OFFICIAL SERVICES / SECURE SIGN-IN</div><h1>YOUR <em>SERVICES</em></h1><p>Open each official service in your default browser. This gives sign-in and pop-up windows full browser support.</p></div><span className="beta-tag">SERVICE HUB / PREVIEW</span></div>
    <div className="service-grid">
      <article className="service-card vk-service">
        <div className="service-card-top"><span className="service-mark">VK</span><span className="service-state">DEFAULT BROWSER</span></div>
        <div className="service-card-copy"><h2>VK <em>MUSIC</em></h2><p>Open your VK Music account and use your existing subscription in the official service.</p></div>
        <button className="primary-btn" onClick={() => onOpen("vk")}>OPEN VK MUSIC IN BROWSER <ExternalLink size={15}/></button>
      </article>
      <article className="service-card soundcloud-service">
        <div className="service-card-top"><span className="service-mark cloud-mark">☁</span><span className="service-state">DEFAULT BROWSER</span></div>
        <div className="service-card-copy"><h2>SOUND<em>CLOUD</em></h2><p>Open SoundCloud, sign in and listen through its official interface and playback rules.</p></div>
        <button className="primary-btn" onClick={() => onOpen("soundcloud")}>OPEN SOUNDCLOUD IN BROWSER <ExternalLink size={15}/></button>
      </article>
    </div>
    <div className="service-disclaimer"><b>HOW THIS WORKS</b><p>Each service opens in your default browser instead of an embedded app window. This uses your normal browser profile, supports provider sign-in popups and can reuse sessions already signed in there. Your password is entered only on the provider's page; ShmoneyCloud does not collect it. The services keep their own players, queues and advertising. A shared cross-service player is not enabled because the providers' public interfaces and terms do not permit us to promise that functionality.</p></div>
  </>;
}

function PlaceholderPage({ page, onImport }: { page: Page; onImport: () => void }) {
  return <div className="placeholder-page"><div className="eyebrow">SHMONEYCLOUD / MODULE</div><h1>{page.toUpperCase()}</h1><p>This module is scaffolded in the navigation. Its data and actions will be enabled as the corresponding backend services are implemented.</p>{page === "Settings" && <div className="settings-card"><div><b>LOCAL MUSIC LIBRARY</b><span>Import audio folders from your device.</span></div><button className="outline-btn" onClick={onImport}>IMPORT FOLDER</button><div className="settings-divider"/><div><b>CONNECTED SOURCES</b><span>Services opens VK Music and SoundCloud in your default browser for reliable sign-in. No passwords are collected by ShmoneyCloud.</span></div><div className="source-tag">LOCAL ONLY</div></div>}</div>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);

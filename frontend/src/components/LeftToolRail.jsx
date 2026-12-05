import { GpsPinIcon, ListClipboardStarsIcon, TopPodiumIcon } from './icons'

// Podpisy są widoczne tylko na telefonie, gdzie pasek jest na dole ekranu (App.css)
function LeftToolRail({ navOpen, topOpen, listOpen, onToggleNav, onToggleTop, onToggleList }) {
  return (
    <nav className="left-tool-rail" aria-label="Narzędzia boczne">
      <button
        type="button"
        className={['left-tool-rail-btn', navOpen ? 'is-active' : ''].filter(Boolean).join(' ')}
        aria-pressed={navOpen}
        aria-label="Nawigacja"
        onClick={onToggleNav}
      >
        <GpsPinIcon />
        <span className="left-tool-rail-label" aria-hidden="true">
          Nawigacja
        </span>
      </button>
      <button
        type="button"
        className={['left-tool-rail-btn', listOpen ? 'is-active' : ''].filter(Boolean).join(' ')}
        aria-pressed={listOpen}
        aria-label="Lista"
        onClick={onToggleList}
      >
        <ListClipboardStarsIcon />
        <span className="left-tool-rail-label" aria-hidden="true">
          Lista
        </span>
      </button>
      <button
        type="button"
        className={['left-tool-rail-btn', topOpen ? 'is-active' : '']
          .filter(Boolean)
          .join(' ')}
        aria-pressed={topOpen}
        aria-label="TOP"
        onClick={onToggleTop}
      >
        <TopPodiumIcon />
        <span className="left-tool-rail-label" aria-hidden="true">
          TOP
        </span>
      </button>
    </nav>
  )
}

export default LeftToolRail

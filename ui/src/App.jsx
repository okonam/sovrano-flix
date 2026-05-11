import { useState, useEffect, useCallback, useRef } from 'react'
import './index.css'

const API = 'http://localhost:9800'

// ── LocalStorage Helpers ──
const STORAGE_KEYS = { HISTORY: 'sflix_history', FAVORITES: 'sflix_favs', PROGRESS: 'sflix_progress' }

function getStorage(key) {
  try { return JSON.parse(localStorage.getItem(key)) || (key === STORAGE_KEYS.PROGRESS ? {} : []) }
  catch { return key === STORAGE_KEYS.PROGRESS ? {} : [] }
}
function setStorage(key, val) { localStorage.setItem(key, JSON.stringify(val)) }
function addToHistory(id) { const h = getStorage(STORAGE_KEYS.HISTORY).filter(x => x !== id); h.unshift(id); setStorage(STORAGE_KEYS.HISTORY, h.slice(0, 100)) }
function isWatched(id) { return getStorage(STORAGE_KEYS.HISTORY).includes(id) }
function toggleFavorite(id) { const f = getStorage(STORAGE_KEYS.FAVORITES); setStorage(STORAGE_KEYS.FAVORITES, f.includes(id) ? f.filter(x => x !== id) : [id, ...f]) }
function isFavorite(id) { return getStorage(STORAGE_KEYS.FAVORITES).includes(id) }
function saveProgress(id, time) { const p = getStorage(STORAGE_KEYS.PROGRESS); p[id] = time; setStorage(STORAGE_KEYS.PROGRESS, p) }
function getProgress(id) { return getStorage(STORAGE_KEYS.PROGRESS)[id] || 0 }

// ═══════════════════════════════════
// NAVBAR
// ═══════════════════════════════════
function Navbar({ totalVideos, totalCategories, searchQuery, onSearch, onUltraHot, onTV, onHome }) {
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const handler = () => setScrolled(window.scrollY > 60)
    window.addEventListener('scroll', handler)
    return () => window.removeEventListener('scroll', handler)
  }, [])

  return (
    <nav className={`navbar ${scrolled ? 'scrolled' : ''}`}>
      <div className="nav-brand" onClick={onHome}>
        🎬 Sovrano<span>Flix</span>
      </div>
      <div className="nav-right">
        <div className="search-box">
          <span>🔍</span>
          <input
            type="text"
            placeholder="Buscar vídeos..."
            value={searchQuery}
            onChange={(e) => onSearch(e.target.value)}
          />
        </div>
        <button className="nav-btn-tv" onClick={onTV}>📺 SovranoTV</button>
        <button className="nav-btn-hot" onClick={onUltraHot}>🔥 Ultra Hot</button>
        <div className="nav-stat"><b>{totalCategories}</b> coleções</div>
        <div className="nav-stat"><b>{totalVideos}</b> vídeos</div>
      </div>
    </nav>
  )
}

// ═══════════════════════════════════
// FILTER BAR
// ═══════════════════════════════════
function FilterBar({ filter, onFilterChange, onClear }) {
  return (
    <div className="filter-bar">
      <span className="filter-label">⏱ Filtro</span>
      <select
        className="filter-select"
        value={filter.mode}
        onChange={(e) => onFilterChange({ ...filter, mode: e.target.value })}
      >
        <option value="more">Mais de</option>
        <option value="less">Menos de</option>
      </select>
      <input
        className="filter-input"
        type="number"
        min="1"
        value={filter.minutes}
        onChange={(e) => onFilterChange({ ...filter, minutes: parseInt(e.target.value) || 1 })}
      />
      <span className="filter-label" style={{ textTransform: 'none', letterSpacing: 0 }}>minutos</span>
      <button className="filter-btn" onClick={() => onFilterChange({ ...filter, active: true })}>Aplicar</button>
      {filter.active && <button className="filter-clear" onClick={onClear}>✕ Limpar</button>}
    </div>
  )
}

// ═══════════════════════════════════
// HERO BANNER
// ═══════════════════════════════════
function Hero({ featured, onPlay, onShuffle }) {
  const [current, setCurrent] = useState(0)

  useEffect(() => {
    if (!featured || featured.length === 0) return
    const timer = setInterval(() => setCurrent(prev => (prev + 1) % featured.length), 8000)
    return () => clearInterval(timer)
  }, [featured])

  if (!featured || featured.length === 0) return null

  const goPrev = () => setCurrent(prev => (prev - 1 + featured.length) % featured.length)
  const goNext = () => setCurrent(prev => (prev + 1) % featured.length)

  return (
    <div className="hero">
      {featured.map((item, i) => (
        <div key={item.id + i} className={`hero-slide ${i === current ? 'active' : ''}`}>
          <img src={`${API}/api/thumb/${item.id}`} alt="" className="hero-bg"
               onError={(e) => { e.target.style.display = 'none' }} />
          <div className="hero-bg-placeholder" style={{ position: 'absolute', inset: 0, zIndex: -1 }} />
          <div className="hero-gradient" />
          <div className="hero-content">
            <div className="hero-category">{item.category}</div>
            <h1 className="hero-title">{item.title}</h1>
            <div className="hero-meta">{item.category}</div>
            <div className="hero-actions">
              <button className="btn-play" onClick={() => onPlay(item)}>▶ Reproduzir</button>
              <button className="btn-shuffle" onClick={onShuffle}>🔀 New Shuffle</button>
            </div>
          </div>
        </div>
      ))}

      <button className="hero-arrow hero-arrow--left" onClick={goPrev}>‹</button>
      <button className="hero-arrow hero-arrow--right" onClick={goNext}>›</button>

      <div className="hero-dots">
        {featured.map((_, i) => (
          <button key={i} className={`hero-dot ${i === current ? 'active' : ''}`} onClick={() => setCurrent(i)} />
        ))}
      </div>
    </div>
  )
}

// ═══════════════════════════════════
// FEATURED CATEGORIES STRIP
// ═══════════════════════════════════
function FeaturedCategories({ onOpenCategory }) {
  const [cats, setCats] = useState([])

  const fetchCats = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/random-categories?count=7`)
      const data = await res.json()
      setCats(data)
    } catch (e) { console.error(e) }
  }, [])

  useEffect(() => { fetchCats() }, [fetchCats])

  if (cats.length === 0) return null

  return (
    <div className="featured-cats">
      <div className="featured-cats-title">Explorar Coleções</div>
      <div className="featured-cats-grid">
        {cats.map(cat => (
          <div key={cat.slug} className="featured-cat-card" onClick={() => onOpenCategory(cat.slug)}>
            {cat.preview ? (
              <img src={`${API}/api/thumb/${cat.preview}`} alt="" className="featured-cat-bg"
                   onError={(e) => { e.target.style.display = 'none' }} />
            ) : (
              <div className="featured-cat-bg-placeholder" />
            )}
            <div className="featured-cat-overlay">
              <div className="featured-cat-name">{cat.name}</div>
              <div className="featured-cat-count">{cat.count} vídeos</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ═══════════════════════════════════
// VIDEO CARD
// ═══════════════════════════════════
function VideoCard({ video, onPlay }) {
  const [thumbLoaded, setThumbLoaded] = useState(false)
  const [fav, setFav] = useState(isFavorite(video.id))
  const watched = isWatched(video.id)

  const handleFav = (e) => {
    e.stopPropagation()
    toggleFavorite(video.id)
    setFav(!fav)
  }

  return (
    <div className={`video-card ${watched ? 'watched' : ''}`} onClick={() => onPlay(video)}>
      {!thumbLoaded && <div className="card-thumb-placeholder">🎬</div>}
      <img
        src={`${API}/api/thumb/${video.id}`}
        alt={video.title}
        className="card-thumb"
        style={{ display: thumbLoaded ? 'block' : 'none' }}
        onLoad={() => setThumbLoaded(true)}
        onError={() => setThumbLoaded(false)}
        loading="lazy"
      />
      <div className="card-overlay">
        <div className="card-play-btn">▶</div>
      </div>
      <button className={`card-fav ${fav ? 'active' : ''}`} onClick={handleFav}>
        {fav ? '❤️' : '🤍'}
      </button>
      {watched && <div className="card-watched-badge">✓</div>}
      <div className="card-info">
        <div className="card-title" title={video.title}>{video.title}</div>
        <div className="card-meta">{video.category || ''}</div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════
// CATEGORY ROW
// ═══════════════════════════════════
function CategoryRow({ category, onPlay, onOpenCategory }) {
  const previewCount = 5
  const videos = category.videos.slice(0, previewCount)
  const hasMore = category.count > previewCount

  return (
    <div className="content-section">
      <div className="row-header">
        <h2 className="row-title">{category.name}</h2>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span className="row-count">{category.count} vídeos</span>
          {hasMore && (
            <button className="row-see-all" onClick={() => onOpenCategory(category.slug)}>
              Ver tudo →
            </button>
          )}
        </div>
      </div>
      <div className="row-carousel">
        {videos.map(v => (
          <VideoCard key={v.id} video={{ ...v, category: category.name }} onPlay={onPlay} />
        ))}
      </div>
    </div>
  )
}

// ═══════════════════════════════════
// CATEGORY VIEW (INTERNAL)
// ═══════════════════════════════════
function CategoryView({ slug, onPlay, onBack, onHome }) {
  const [category, setCategory] = useState(null)

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch(`${API}/api/category/${slug}`)
        const data = await res.json()
        setCategory(data)
      } catch (e) { console.error(e) }
    }
    load()
  }, [slug])

  if (!category) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <div className="loading-text">Carregando...</div>
      </div>
    )
  }

  return (
    <>
      <div className="category-view">
        <div className="category-header">
          <div className="category-name">{category.name}</div>
          <div className="category-count">{category.count} vídeos</div>
        </div>

        {/* Subcategories */}
        {category.subcategories && category.subcategories.length > 0 && (
          category.subcategories.map(sub => (
            <div key={sub.slug} style={{ marginBottom: 40 }}>
              <div className="row-header">
                <h2 className="row-title">{sub.name}</h2>
                <span className="row-count">{sub.count} vídeos</span>
              </div>
              <div className="row-carousel">
                {sub.videos.slice(0, 5).map(v => (
                  <VideoCard key={v.id} video={{ ...v, category: sub.name }} onPlay={onPlay} />
                ))}
              </div>
            </div>
          ))
        )}

        {/* Main videos */}
        <div className="category-grid">
          {category.videos.map(v => (
            <VideoCard key={v.id} video={{ ...v, category: category.name }} onPlay={onPlay} />
          ))}
        </div>
      </div>

      <div className="floating-actions">
        <button className="floating-btn floating-btn--back" onClick={onBack}>← Voltar</button>
        <button className="floating-btn floating-btn--home" onClick={onHome}>🏠 Dashboard</button>
      </div>
    </>
  )
}

// ═══════════════════════════════════
// VIDEO PLAYER
// ═══════════════════════════════════
function VideoPlayer({ video, onClose }) {
  const videoRef = useRef(null)
  const [speed, setSpeed] = useState(1)

  useEffect(() => {
    addToHistory(video.id)
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => {
      document.removeEventListener('keydown', handler)
      if (videoRef.current) saveProgress(video.id, videoRef.current.currentTime)
    }
  }, [onClose, video.id])

  // Resume from saved progress
  const handleLoaded = () => {
    const saved = getProgress(video.id)
    if (saved > 5 && videoRef.current) videoRef.current.currentTime = saved
  }

  const changeSpeed = (s) => {
    setSpeed(s)
    if (videoRef.current) videoRef.current.playbackRate = s
  }

  const openExplorer = async () => {
    try {
      await fetch(`${API}/api/open-explorer/${video.id}`, { method: 'POST' })
    } catch (e) { console.error(e) }
  }

  return (
    <div className="player-overlay" onClick={onClose}>
      <div className="player-container" onClick={(e) => e.stopPropagation()}>
        <button className="player-close" onClick={onClose}>✕</button>
        <video
          ref={videoRef}
          className="player-video"
          src={`${API}/api/stream/${video.id}`}
          controls
          autoPlay
          onLoadedMetadata={handleLoaded}
        />
        <div className="player-info">
          <div className="player-title">{video.title}</div>
          <div className="player-category">{video.category}</div>
        </div>
        <div className="player-controls">
          {[1, 1.5, 2].map(s => (
            <button
              key={s}
              className={`speed-btn ${speed === s ? 'active' : ''}`}
              onClick={() => changeSpeed(s)}
            >
              {s}x
            </button>
          ))}
          <button className="explorer-btn" onClick={openExplorer}>
            📂 Abrir no Explorer
          </button>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════
// ULTRA HOT MODE
// ═══════════════════════════════════
function UltraHot({ onClose }) {
  const [videos, setVideos] = useState([])
  const [shuffleKey, setShuffleKey] = useState(0)

  const shuffle = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/random-videos?count=4`)
      const data = await res.json()
      setVideos(data)
      setShuffleKey(prev => prev + 1)
    } catch (e) { console.error(e) }
  }, [])

  useEffect(() => { shuffle() }, [shuffle])

  const openExplorer = async (videoId) => {
    try {
      await fetch(`${API}/api/open-explorer/${videoId}`, { method: 'POST' })
    } catch (e) { console.error(e) }
  }

  return (
    <div className="ultra-hot">
      {videos.map((v, i) => (
        <div key={`${shuffleKey}-${i}`} className="ultra-hot-cell">
          <video
            src={`${API}/api/stream/${v.id}`}
            autoPlay
            muted={i > 0}
            controls
            preload="metadata"
          />
          <div className="ultra-hot-label">{v.category}</div>
          <button
            className="ultra-hot-explorer"
            onClick={() => openExplorer(v.id)}
            title="Abrir no Explorer"
          >
            📂
          </button>
        </div>
      ))}

      <div className="floating-actions">
        <button className="floating-btn floating-btn--back" onClick={onClose}>← Dashboard</button>
        <button className="floating-btn floating-btn--shuffle" onClick={shuffle}>🔀 New Shuffle</button>
      </div>
    </div>
  )
}

// ═══════════════════════════════════
// SOVRANO TV
// ═══════════════════════════════════
function SovranoTV({ onClose }) {
  const videoRef = useRef(null)
  const [video, setVideo] = useState(null)
  const [countdown, setCountdown] = useState(60)
  const timerRef = useRef(null)

  const loadNext = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/tv-random`)
      const data = await res.json()
      setVideo(data)
      setCountdown(60)
    } catch (e) { console.error(e) }
  }, [])

  useEffect(() => { loadNext() }, [loadNext])

  // When video metadata loads, seek to random position
  const handleLoaded = () => {
    const el = videoRef.current
    if (!el || !el.duration || el.duration < 120) return
    const maxStart = el.duration - 65
    const randomStart = Math.random() * Math.max(0, maxStart)
    el.currentTime = randomStart
    el.play().catch(() => {})
  }

  // Countdown timer — switch after 60s
  useEffect(() => {
    if (!video) return
    if (timerRef.current) clearInterval(timerRef.current)
    timerRef.current = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          loadNext()
          return 60
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timerRef.current)
  }, [video, loadNext])

  useEffect(() => {
    const handler = (e) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [onClose])

  return (
    <div className="sovrano-tv">
      {video && (
        <video
          ref={videoRef}
          key={video.id}
          className="sovrano-tv-video"
          src={`${API}/api/stream/${video.id}`}
          autoPlay
          onLoadedMetadata={handleLoaded}
        />
      )}
      <div className="sovrano-tv-overlay">
        <div className="sovrano-tv-badge">
          <span className="sovrano-tv-live">● LIVE</span>
          📺 SovranoTV
        </div>
        {video && <div className="sovrano-tv-now">{video.category} — {video.title}</div>}
        <div className="sovrano-tv-timer">Próximo em {countdown}s</div>
      </div>
      <div className="floating-actions">
        <button className="floating-btn floating-btn--back" onClick={onClose}>← Dashboard</button>
      </div>
    </div>
  )
}

// ═══════════════════════════════════
// APP
// ═══════════════════════════════════
function App() {
  const [library, setLibrary] = useState(null)
  const [featured, setFeatured] = useState([])
  const [playing, setPlaying] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState('dashboard') // dashboard | category | ultra-hot
  const [categorySlug, setCategorySlug] = useState(null)
  const [filter, setFilter] = useState({ mode: 'more', minutes: 10, active: false })
  const searchTimer = useRef(null)

  // Load library
  useEffect(() => {
    async function load() {
      try {
        const [libRes, featRes] = await Promise.all([
          fetch(`${API}/api/library`),
          fetch(`${API}/api/featured`),
        ])
        setLibrary(await libRes.json())
        setFeatured(await featRes.json())
      } catch (err) {
        console.error('Failed to load library:', err)
      } finally {
        setLoading(false)
      }
    }
    load()
  }, [])

  // Shuffle hero
  const shuffleHero = useCallback(async () => {
    try {
      const res = await fetch(`${API}/api/featured`)
      setFeatured(await res.json())
    } catch (e) { console.error(e) }
  }, [])

  // Search
  const handleSearch = useCallback((query) => {
    setSearchQuery(query)
    if (searchTimer.current) clearTimeout(searchTimer.current)
    if (!query || query.length < 2) { setSearchResults(null); return }
    searchTimer.current = setTimeout(async () => {
      try {
        const res = await fetch(`${API}/api/search?q=${encodeURIComponent(query)}`)
        const data = await res.json()
        setSearchResults(data.results)
      } catch (e) { console.error(e) }
    }, 350)
  }, [])

  // Open category
  const openCategory = (slug) => {
    setCategorySlug(slug)
    setView('category')
    window.scrollTo(0, 0)
  }

  // Go home
  const goHome = () => {
    setView('dashboard')
    setCategorySlug(null)
    setSearchQuery('')
    setSearchResults(null)
    window.scrollTo(0, 0)
  }

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
        <div className="loading-text">Carregando Biblioteca...</div>
      </div>
    )
  }

  // Filter categories by duration (exclude unknowns when filter active)
  let categories = library?.categories || []
  if (filter.active) {
    const thresholdSec = filter.minutes * 60
    categories = categories.map(cat => ({
      ...cat,
      videos: cat.videos.filter(v => {
        if (v.duration == null) return false
        return filter.mode === 'more' ? v.duration >= thresholdSec : v.duration <= thresholdSec
      }),
    })).map(cat => ({ ...cat, count: cat.videos.length })).filter(cat => cat.count > 0)
  }

  // Ultra Hot view
  if (view === 'ultra-hot') {
    return <UltraHot onClose={goHome} />
  }

  // SovranoTV view
  if (view === 'sovrano-tv') {
    return <SovranoTV onClose={goHome} />
  }

  // Category view
  if (view === 'category' && categorySlug) {
    return (
      <>
        <Navbar
          totalVideos={library?.totalVideos || 0}
          totalCategories={library?.totalCategories || 0}
          searchQuery={searchQuery}
          onSearch={handleSearch}
          onUltraHot={() => setView('ultra-hot')}
          onTV={() => setView('sovrano-tv')}
          onHome={goHome}
        />
        <CategoryView
          slug={categorySlug}
          onPlay={setPlaying}
          onBack={() => { setView('dashboard'); window.scrollTo(0, 0) }}
          onHome={goHome}
        />
        {playing && <VideoPlayer video={playing} onClose={() => setPlaying(null)} />}
      </>
    )
  }

  // Dashboard view
  const displayCategories = [...categories].sort(() => Math.random() - 0.5)

  return (
    <>
      <Navbar
        totalVideos={library?.totalVideos || 0}
        totalCategories={library?.totalCategories || 0}
        searchQuery={searchQuery}
        onSearch={handleSearch}
        onUltraHot={() => setView('ultra-hot')}
        onTV={() => setView('sovrano-tv')}
        onHome={goHome}
      />

      {searchResults ? (
        <div className="search-results">
          <h2 className="search-results-title">
            Resultados para "<span>{searchQuery}</span>"
          </h2>
          {searchResults.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🔍</div>
              <p>Nenhum resultado encontrado</p>
            </div>
          ) : (
            <div className="search-grid">
              {searchResults.map(v => (
                <VideoCard key={v.id} video={v} onPlay={setPlaying} />
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          <Hero featured={featured} onPlay={setPlaying} onShuffle={shuffleHero} />
          <FilterBar filter={filter} onFilterChange={setFilter} onClear={() => setFilter({ mode: 'more', minutes: 10, active: false })} />
          <FeaturedCategories onOpenCategory={openCategory} />

          {displayCategories.map(cat => (
            <CategoryRow key={cat.slug} category={cat} onPlay={setPlaying} onOpenCategory={openCategory} />
          ))}
        </>
      )}

      {playing && <VideoPlayer video={playing} onClose={() => setPlaying(null)} />}
    </>
  )
}

export default App

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

type Point = { x: number; y: number }
type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'

const BOARD_COLS = 20
const BOARD_ROWS = 20
const CELL_SIZE = 20
const TICK_MS_DEFAULT = 140
const LEVEL_THRESHOLD = 10

function shadeColor(hex: string, percent: number): string {
  // hex like #rrggbb, percent -100..100
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return hex
  const r = parseInt(clean.substring(0, 2), 16)
  const g = parseInt(clean.substring(2, 4), 16)
  const b = parseInt(clean.substring(4, 6), 16)
  const amt = Math.round(2.55 * percent)
  const nr = Math.max(0, Math.min(255, r + amt))
  const ng = Math.max(0, Math.min(255, g + amt))
  const nb = Math.max(0, Math.min(255, b + amt))
  const toHex = (n: number) => n.toString(16).padStart(2, '0')
  return `#${toHex(nr)}${toHex(ng)}${toHex(nb)}`
}

function generateObstacles(level: number, forbidden: Point[], cols: number, rows: number): Point[] {
  if (level <= 1) return []
  const count = Math.min((level - 1) * 8, Math.floor(cols * rows * 0.35))
  const occupied = new Set(forbidden.map((p) => `${p.x},${p.y}`))
  const obstacles: Point[] = []
  let attempts = 0
  while (obstacles.length < count && attempts < count * 50) {
    attempts++
    const x = Math.floor(Math.random() * cols)
    const y = Math.floor(Math.random() * rows)
    const key = `${x},${y}`
    if (!occupied.has(key)) {
      obstacles.push({ x, y })
      occupied.add(key)
    }
  }
  return obstacles
}

function getNextHead(current: Point, direction: Direction): Point {
  switch (direction) {
    case 'UP':
      return { x: current.x, y: current.y - 1 }
    case 'DOWN':
      return { x: current.x, y: current.y + 1 }
    case 'LEFT':
      return { x: current.x - 1, y: current.y }
    case 'RIGHT':
      return { x: current.x + 1, y: current.y }
  }
}

function pointsEqual(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y
}

function randomFood(forbidden: Point[], cols: number, rows: number): Point {
  const occupied = new Set(forbidden.map((p) => `${p.x},${p.y}`))
  while (true) {
    const x = Math.floor(Math.random() * cols)
    const y = Math.floor(Math.random() * rows)
    const key = `${x},${y}`
    if (!occupied.has(key)) return { x, y }
  }
}

export default function SnakeGame() {
  const [snake, setSnake] = useState<Point[]>([{ x: 8, y: 10 }, { x: 9, y: 10 }, { x: 10, y: 10 }])
  const [direction, setDirection] = useState<Direction>('RIGHT')
  const [food, setFood] = useState<Point>(() => randomFood([{ x: 10, y: 10 }], BOARD_COLS, BOARD_ROWS))
  const [score, setScore] = useState(0)
  const [highScore, setHighScore] = useState<number>(() => {
    const stored = localStorage.getItem('snake_highscore')
    return stored ? Number(stored) : 0
  })
  const [speedMs, setSpeedMs] = useState(TICK_MS_DEFAULT)
  const [isRunning, setIsRunning] = useState(true)
  const [isGameOver, setIsGameOver] = useState(false)
  const [snakeColor, setSnakeColor] = useState<string>(() => {
    return localStorage.getItem('snake_color') || '#22c55e'
  })
  const [level, setLevel] = useState<number>(1)
  const [levelScore, setLevelScore] = useState<number>(0)
  const [obstacles, setObstacles] = useState<Point[]>([])

  const boardWidth = BOARD_COLS * CELL_SIZE
  const boardHeight = BOARD_ROWS * CELL_SIZE

  const directionRef = useRef(direction)
  directionRef.current = direction

  const pendingDirectionRef = useRef<Direction | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const canTurn = useCallback((from: Direction, to: Direction) => {
    if (from === 'UP' && to === 'DOWN') return false
    if (from === 'DOWN' && to === 'UP') return false
    if (from === 'LEFT' && to === 'RIGHT') return false
    if (from === 'RIGHT' && to === 'LEFT') return false
    return true
  }, [])

  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const key = e.key
      const code = (e as KeyboardEvent).code || ''
      // legacy fallback
      const keyCode = (e as unknown as { keyCode?: number; which?: number }).keyCode || (e as unknown as { which?: number }).which || 0
      // (debug logging removed)

      if (key === ' ') {
        e.preventDefault()
        if (isGameOver) return
        setIsRunning((r) => !r)
        return
      }

      let next: Direction | null = null
      const keyLower = key.toLowerCase()
      if (
        key === 'ArrowUp' || key === 'Up' || code === 'ArrowUp' || code === 'KeyW' || keyLower === 'w' || keyCode === 38
      ) next = 'UP'
      if (
        key === 'ArrowDown' || key === 'Down' || code === 'ArrowDown' || code === 'KeyS' || keyLower === 's' || keyCode === 40
      ) next = 'DOWN'
      if (
        key === 'ArrowLeft' || key === 'Left' || code === 'ArrowLeft' || code === 'KeyA' || keyLower === 'a' || keyCode === 37
      ) next = 'LEFT'
      if (
        key === 'ArrowRight' || key === 'Right' || code === 'ArrowRight' || code === 'KeyD' || keyLower === 'd' || keyCode === 39
      ) next = 'RIGHT'
      if (!next) return

      // Prevent page from scrolling with arrow keys
      e.preventDefault()

      const current = directionRef.current
      if (canTurn(current, next)) {
        pendingDirectionRef.current = next
        // Apply immediately so the UI reflects the new direction before the next tick
        directionRef.current = next
        setDirection(next)
      }
    },
    [canTurn, isGameOver]
  )

  const handleDirectionInput = useCallback((next: Direction) => {
    if (isGameOver) return
    const current = directionRef.current
    if (canTurn(current, next)) {
      pendingDirectionRef.current = next
      directionRef.current = next
      setDirection(next)
    }
  }, [canTurn, isGameOver])

  useEffect(() => {
    const targets: (Window | Document | HTMLElement)[] = [window, document]
    if (document.body) targets.push(document.body)

    targets.forEach((t) => t.addEventListener('keydown', onKeyDown as EventListener, true))
    return () => {
      targets.forEach((t) => t.removeEventListener('keydown', onKeyDown as EventListener, true))
    }
  }, [onKeyDown])

  useEffect(() => {
    localStorage.setItem('snake_color', snakeColor)
  }, [snakeColor])

  // Ensure the game container has focus so keyboard works even inside iframes or embeds
  useEffect(() => {
    containerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!isRunning || isGameOver) return
    const id = setInterval(() => {
      setSnake((prev) => {
        const effectiveDirection = pendingDirectionRef.current && canTurn(directionRef.current, pendingDirectionRef.current)
          ? pendingDirectionRef.current
          : directionRef.current
        pendingDirectionRef.current = null
        setDirection(effectiveDirection)

        const head = prev[prev.length - 1]
        const nextHead = getNextHead(head, effectiveDirection)

        // collisions: walls
        if (
          nextHead.x < 0 || nextHead.y < 0 ||
          nextHead.x >= BOARD_COLS || nextHead.y >= BOARD_ROWS
        ) {
          setIsGameOver(true)
          setIsRunning(false)
          return prev
        }
        // collisions: obstacles
        for (let i = 0; i < obstacles.length; i++) {
          if (pointsEqual(obstacles[i], nextHead)) {
            setIsGameOver(true)
            setIsRunning(false)
            return prev
          }
        }
        // collisions: self
        for (let i = 0; i < prev.length; i++) {
          if (pointsEqual(prev[i], nextHead)) {
            setIsGameOver(true)
            setIsRunning(false)
            return prev
          }
        }

        const newSnake = [...prev, nextHead]
        const ateFood = pointsEqual(nextHead, food)
        if (ateFood) {
          setScore((s) => s + 1)
          setLevelScore((ls) => ls + 1)
          const newFood = randomFood([...newSnake, ...obstacles], BOARD_COLS, BOARD_ROWS)
          setFood(newFood)
          if ((score + 1) > highScore) {
            const nextHigh = score + 1
            setHighScore(nextHigh)
            localStorage.setItem('snake_highscore', String(nextHigh))
          }
          // speed up slightly
          setSpeedMs((ms) => Math.max(60, Math.floor(ms * 0.97)))

          // Level-up check: threshold per level, max 10
          if (level < 10 && levelScore + 1 >= LEVEL_THRESHOLD) {
            setLevel((lv) => lv + 1)
            setLevelScore(0)
            // regenerate obstacles for new level
            const nextObstacles = generateObstacles(level + 1, [...newSnake, newFood], BOARD_COLS, BOARD_ROWS)
            setObstacles(nextObstacles)
          }
          return newSnake
        } else {
          newSnake.shift()
          return newSnake
        }
      })
    }, speedMs)
    return () => clearInterval(id)
  }, [isRunning, isGameOver, speedMs, food, canTurn, obstacles, highScore, score, level, levelScore])

  const resetGame = useCallback(() => {
    setSnake([{ x: 8, y: 10 }, { x: 9, y: 10 }, { x: 10, y: 10 }])
    setDirection('RIGHT')
    directionRef.current = 'RIGHT'
    pendingDirectionRef.current = null
    setFood(randomFood([{ x: 10, y: 10 }], BOARD_COLS, BOARD_ROWS))
    setScore(0)
    setSpeedMs(TICK_MS_DEFAULT)
    setIsGameOver(false)
    setIsRunning(true)
    setLevel(1)
    setLevelScore(0)
    setObstacles([])
  }, [])

  const gridStyle = useMemo(() => ({
    position: 'relative' as const,
    width: `${boardWidth}px`,
    height: `${boardHeight}px`,
    backgroundColor: '#111',
    border: '2px solid #333',
    boxShadow: '0 0 0 4px #000 inset',
    margin: '0 auto',
    display: 'grid',
    gridTemplateColumns: `repeat(${BOARD_COLS}, ${CELL_SIZE}px)`,
    gridTemplateRows: `repeat(${BOARD_ROWS}, ${CELL_SIZE}px)`,
  }), [boardWidth, boardHeight])

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={(e) => onKeyDown(e as unknown as KeyboardEvent)}
      style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center', outline: 'none' }}
    >
      <h1>贪吃蛇 Snake</h1>

      {/* 信息行：关卡与分数（更大更醒目） */}
      <div style={{ display: 'flex', gap: '20px', alignItems: 'center', justifyContent: 'center', width: `${boardWidth}px`, fontSize: 18, fontWeight: 600 }}>
        <div style={{ color: '#60a5fa' }}>关卡: {level} / 10</div>
        <div style={{ color: '#22c55e' }}>分数: {score}</div>
        <div>最高: {highScore}</div>
        <div>本关还差: {Math.max(0, LEVEL_THRESHOLD - levelScore)} 分</div>
      </div>

      {/* 设置行：颜色与提示 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px', width: `${boardWidth}px` }}>
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center' }}>
          <div style={{ display: 'none' }}>速度: {speedMs}ms</div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            颜色
            <input
              type="color"
              value={snakeColor}
              onChange={(e) => setSnakeColor(e.target.value)}
              style={{ width: 28, height: 18, padding: 0, border: 'none', background: 'transparent', cursor: 'pointer' }}
              aria-label="蛇颜色"
            />
          </label>
          <div style={{ fontSize: '12px', color: '#888' }}>方向键 / WASD 控制</div>
        </div>
      </div>

      {/* 操作行：继续与重开（单独一行，放在颜色和控制下面） */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '12px', width: `${boardWidth}px` }}>
        <button onClick={() => setIsRunning((r) => !r)} disabled={isGameOver}>
          {isRunning ? '暂停' : '继续'} (Space)
        </button>
        <button onClick={resetGame}>重开</button>
      </div>

      <div style={gridStyle}>
        {Array.from({ length: BOARD_ROWS * BOARD_COLS }).map((_, i) => (
          <div key={i} style={{
            width: `${CELL_SIZE}px`,
            height: `${CELL_SIZE}px`,
            boxSizing: 'border-box',
            border: '1px solid #1f1f1f',
          }} />
        ))}

        {obstacles.map((o, idx) => (
          <div
            key={`o-${idx}`}
            style={{
              position: 'absolute',
              left: o.x * CELL_SIZE,
              top: o.y * CELL_SIZE,
              width: CELL_SIZE,
              height: CELL_SIZE,
              background: '#6b7280',
              outline: '1px solid #374151',
              borderRadius: 2,
            }}
          />
        ))}

        {snake.map((segment, idx) => (
          <div
            key={`s-${idx}`}
            style={{
              position: 'absolute',
              left: segment.x * CELL_SIZE,
              top: segment.y * CELL_SIZE,
              width: CELL_SIZE,
              height: CELL_SIZE,
              background: idx === snake.length - 1 ? snakeColor : snakeColor,
              borderRadius: idx === snake.length - 1 ? '4px' : '2px',
              outline: `1px solid ${shadeColor(snakeColor, -35)}`,
            }}
          />
        ))}

        <div
          style={{
            position: 'absolute',
            left: food.x * CELL_SIZE,
            top: food.y * CELL_SIZE,
            width: CELL_SIZE,
            height: CELL_SIZE,
            background: '#ef4444',
            borderRadius: 4,
            outline: '1px solid #7f1d1d',
          }}
        />

        {isGameOver && (
          <div style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: '100%',
            height: '100%',
            background: 'rgba(0,0,0,0.6)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 24,
            fontWeight: 700,
            flexDirection: 'column',
            gap: 8,
          }}>
            <div>游戏结束</div>
            <button onClick={resetGame}>再来一局</button>
          </div>
        )}
      </div>
      {/* Mobile controls (D-pad) */}
      <div style={{ display: 'flex', justifyContent: 'center', width: `${boardWidth}px` }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 64px)', gridTemplateRows: 'repeat(3, 64px)', gap: 8, touchAction: 'manipulation', userSelect: 'none' }}>
          <div />
          <button onClick={(e) => { e.preventDefault(); handleDirectionInput('UP') }} aria-label="上" style={{ fontSize: 18, borderRadius: 8, padding: 8, touchAction: 'manipulation' }}>⬆︎</button>
          <div />

          <button onClick={(e) => { e.preventDefault(); handleDirectionInput('LEFT') }} aria-label="左" style={{ fontSize: 18, borderRadius: 8, padding: 8, touchAction: 'manipulation' }}>⬅︎</button>
          <div />
          <button onClick={(e) => { e.preventDefault(); handleDirectionInput('RIGHT') }} aria-label="右" style={{ fontSize: 18, borderRadius: 8, padding: 8, touchAction: 'manipulation' }}>➡︎</button>

          <div />
          <button onClick={(e) => { e.preventDefault(); handleDirectionInput('DOWN') }} aria-label="下" style={{ fontSize: 18, borderRadius: 8, padding: 8, touchAction: 'manipulation' }}>⬇︎</button>
          <div />
        </div>
      </div>
    </div>
  )
}



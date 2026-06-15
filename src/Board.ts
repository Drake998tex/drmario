import { Cell } from './Cell';
import { Pill } from './Pill';
import { CellColor, PillShape, RotationStep } from './types';

const COLS = 8;
const ROWS = 16;
const CELL_SIZE = 16;
const COLORS: CellColor[] = ['blue', 'brown', 'yellow'];
const START_LEVEL = 0;
const MAX_VIRUSES = 56;
const PILL_SPAWN_DELAY_MS = 910;
const CLEARING_STAGGER_FRAMES = 3;
const CLEARING_X_FRAMES = 7;
const CLEARING_EMPTY_FRAMES = 5;

export type GameState = 'playing' | 'paused' | 'gameOver' | 'stageComplete';

interface PillCellSnapshot {
    x: number;
    y: number;
    color: CellColor;
    shape: PillShape;
    pairId: number | null;
}

interface ClearingCell {
    x: number;
    y: number;
}

/**
 * Funkcje wołane przez planszę, gdy warstwa HTML ma zareagować animacją.
 */
export interface BoardCallbacks {
    onPillSpawned?(color1: CellColor, color2: CellColor): void;
    onVirusesCleared?(colors: CellColor[]): void;
    onGameOver?(): void;
    onStageStarted?(): void;
}

/**
 * Główna logika gry: plansza, wirusy, aktywna tabletka, punkty i stany gry.
 */
export class Board {
    grid: Cell[][];
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    pill: Pill | null;
    score: number;
    top: number;
    level: number;
    tick: number;
    dropInterval: number;
    state: GameState;
    resolving: boolean;
    private pendingPill: Pill | null;
    private pendingPillReadyAt: number;
    private resolveTick: number;
    private clearingTick: number;
    private clearingCells: ClearingCell[];
    private lockedDrop: boolean;
    private nextPairId: number;
    private nextColors: [CellColor, CellColor];
    private callbacks: BoardCallbacks;

    /**
     * @param canvas Canvas, na którym rysowana jest studnia z tabletkami.
     * @param callbacks Opcjonalne funkcje do uruchamiania animacji poza canvasem.
     */
    constructor(canvas: HTMLCanvasElement, callbacks: BoardCallbacks = {}) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d')!;
        this.canvas.width = COLS * CELL_SIZE;
        this.canvas.height = ROWS * CELL_SIZE;
        this.ctx.imageSmoothingEnabled = false;

        this.grid = [];
        this.pill = null;
        this.score = 0;
        this.top = Number(localStorage.getItem('dr_mario_top')) || 0;
        this.level = START_LEVEL;
        this.tick = 0;
        this.dropInterval = 52;
        this.state = 'playing';
        this.resolving = false;
        this.pendingPill = null;
        this.pendingPillReadyAt = 0;
        this.resolveTick = 0;
        this.clearingTick = 0;
        this.clearingCells = [];
        this.lockedDrop = false;
        this.nextPairId = 1;
        this.nextColors = this.randomPair();
        this.callbacks = callbacks;

        this.newGame();
    }

    /**
     * Startuje nową grę od wskazanego poziomu.
     * @param level Numer poziomu startowego.
     */
    newGame(level: number = START_LEVEL): void {
        this.score = 0;
        this.level = level;
        this.prepareStage();
    }

    advanceStage(): void {
        if (this.state !== 'stageComplete') return;
        this.level++;
        this.prepareStage();
    }

    confirmAction(): void {
        if (this.state === 'stageComplete') {
            this.advanceStage();
        } else if (this.state === 'gameOver') {
            this.newGame();
        } else if (this.state === 'paused') {
            this.togglePause();
        }
    }

    togglePause(): void {
        if (this.state === 'playing') {
            this.state = 'paused';
            this.showPause(true);
        } else if (this.state === 'paused') {
            this.state = 'playing';
            this.showPause(false);
        }
        this.updateUI();
    }

    pause(): void {
        if (this.state !== 'playing') return;
        this.state = 'paused';
        this.showPause(true);
        this.updateUI();
    }

    initGrid(): void {
        this.grid = [];
        for (let y = 0; y < ROWS; y++) {
            this.grid[y] = [];
            for (let x = 0; x < COLS; x++) {
                this.grid[y][x] = new Cell(x, y);
            }
        }
    }

    placeViruses(count: number): void {
        let placed = 0;
        let attempts = 0;
        const maxAttempts = count * 200;
        const minY = Math.max(4, ROWS - 8 - Math.floor(this.level / 2));

        while (placed < count && attempts < maxAttempts) {
            attempts++;
            const x = Math.floor(Math.random() * COLS);
            const y = Math.floor(Math.random() * (ROWS - minY)) + minY;
            const color = COLORS[Math.floor(Math.random() * COLORS.length)];

            if (!this.grid[y][x].isEmpty) continue;
            if (this.wouldCreateMatch(x, y, color)) continue;

            this.grid[y][x].setVirus(color);
            placed++;
        }

        while (placed < count) {
            const emptyCells = this.emptyCellsInVirusZone(minY);
            if (emptyCells.length === 0) return;
            const cell = emptyCells[Math.floor(Math.random() * emptyCells.length)];
            const color = COLORS[Math.floor(Math.random() * COLORS.length)];
            this.grid[cell.y][cell.x].setVirus(color);
            placed++;
        }
    }

    /**
     * Tworzy kolejną tabletkę i sprawdza, czy gra nie kończy się blokadą wejścia.
     */
    spawnPill(): void {
        const [color1, color2] = this.nextColors;
        this.nextColors = this.randomPair();
        const pill = new Pill(3, 0, color1, color2);
        this.tick = 0;
        this.lockedDrop = false;

        if (!this.canMove(pill)) {
            this.state = 'gameOver';
            this.pill = null;
            this.pendingPill = null;
            this.showGameOver();
            this.callbacks.onGameOver?.();
        } else {
            this.pill = null;
            this.pendingPill = pill;
            this.pendingPillReadyAt = performance.now() + PILL_SPAWN_DELAY_MS;
            this.callbacks.onPillSpawned?.(color1, color2);
        }

        this.updateUI();
    }

    /**
     * Sprawdza, czy tabletka mieści się na planszy i nie nachodzi na zajęte pola.
     * @param pill Tabletka do sprawdzenia.
     * @returns True, jeśli ruch jest możliwy.
     */
    canMove(pill: Pill): boolean {
        for (const segment of pill.getSegments()) {
            if (segment.x < 0 || segment.x >= COLS) return false;
            if (segment.y < 0 || segment.y >= ROWS) return false;
            if (!this.grid[segment.y][segment.x].isEmpty) return false;
        }
        return true;
    }

    countViruses(): number {
        let count = 0;
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (this.grid[y][x].isVirus) count++;
            }
        }
        return count;
    }

    update(): void {
        if (this.state !== 'playing') return;

        if (this.pendingPill) {
            if (performance.now() >= this.pendingPillReadyAt) {
                this.pill = this.pendingPill;
                this.pendingPill = null;
                this.tick = 0;
            }
            return;
        }

        if (this.clearingCells.length > 0) {
            this.updateClearingMatches();
            return;
        }

        if (this.resolving) {
            this.resolveTick++;
            if (this.resolveTick >= 7) {
                this.resolveTick = 0;
                const moved = this.applyGravityStep();

                if (!moved) {
                    this.resolving = false;
                    this.repairLinks();

                    if (this.removeMatches() > 0) {
                        this.resolving = true;
                    } else {
                        this.finishTurn();
                    }
                }
            }
            return;
        }

        if (!this.pill) return;

        this.tick++;
        const interval = this.lockedDrop ? 3 : this.dropInterval;
        if (this.tick >= interval) {
            this.tick = 0;
            this.dropActiveOneRow();
        }
    }

    draw(): void {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                this.grid[y][x].draw(this.ctx);
            }
        }

        if (this.pill) {
            this.pill.draw(this.ctx);
        }
    }

    /**
     * Próbuje wykonać ruch gracza.
     * @param dir Kierunek albo akcja sterowania.
     */
    tryMove(dir: 'left' | 'right' | 'down' | 'rotateLeft' | 'rotateRight' | 'drop'): void {
        if (!this.pill || this.state !== 'playing' || this.resolving) return;

        if (this.lockedDrop && dir !== 'down') return;

        if (dir === 'drop') {
            this.hardDrop();
            return;
        }

        if (dir === 'down') {
            this.lockedDrop = true;
            this.tick = 0;
            this.dropActiveOneRow();
            return;
        }

        if (dir === 'rotateLeft' || dir === 'rotateRight') {
            this.tryRotate(dir === 'rotateLeft' ? -1 : 1);
            return;
        }

        const test = this.pill.clone();
        if (dir === 'left') test.moveLeft();
        if (dir === 'right') test.moveRight();

        if (this.canMove(test)) {
            this.pill.x = test.x;
            this.pill.y = test.y;
        }
    }

    updateUI(): void {
        this.renderDigits('topDisplay', this.top, 7);
        this.renderDigits('scoreDisplay', this.score, 7);
        this.renderDigits('virusDisplay', this.countViruses(), 2, 'virusDigit');
        this.renderDigits('levelDisplay', this.level, 2, 'virusDigit');
    }

    renderDigits(elementId: string, value: number, digits: number, className: string = 'digit'): void {
        const el = document.getElementById(elementId);
        if (!el) return;

        const str = String(Math.max(0, value)).padStart(digits, '0').slice(-digits);
        el.innerHTML = '';

        for (const digit of str) {
            const div = document.createElement('div');
            div.className = className;
            div.style.backgroundImage = `url('./img/cyfry/${digit}.png')`;
            el.appendChild(div);
        }
    }

    private prepareStage(): void {
        this.initGrid();
        this.pill = null;
        this.pendingPill = null;
        this.pendingPillReadyAt = 0;
        this.tick = 0;
        this.resolving = false;
        this.resolveTick = 0;
        this.clearingTick = 0;
        this.clearingCells = [];
        this.lockedDrop = false;
        this.nextPairId = 1;
        this.nextColors = this.randomPair();
        this.dropInterval = Math.max(12, 52 - Math.min(this.level, 12) * 3);
        this.state = 'playing';
        this.hideOverlays();
        this.callbacks.onStageStarted?.();
        this.placeViruses(Math.min(MAX_VIRUSES, 4 + this.level * 4));
        this.spawnPill();
        this.updateUI();
    }

    private randomPair(): [CellColor, CellColor] {
        return [
            COLORS[Math.floor(Math.random() * COLORS.length)],
            COLORS[Math.floor(Math.random() * COLORS.length)]
        ];
    }

    private tryRotate(step: RotationStep): void {
        if (!this.pill) return;

        const kicks = [
            { x: 0, y: 0 },
            { x: -1, y: 0 },
            { x: 1, y: 0 },
            { x: 0, y: -1 },
            { x: -2, y: 0 },
            { x: 2, y: 0 }
        ];

        for (const kick of kicks) {
            const test = this.pill.clone();
            test.rotate(step);
            test.x += kick.x;
            test.y += kick.y;

            if (this.canMove(test)) {
                this.pill.rotationState = test.rotationState;
                this.pill.x = test.x;
                this.pill.y = test.y;
                return;
            }
        }
    }

    private hardDrop(): void {
        if (!this.pill) return;

        let rows = 0;
        while (true) {
            const test = this.pill.clone();
            test.moveDown();
            if (!this.canMove(test)) break;
            this.pill.moveDown();
            rows++;
        }

        this.score += rows * 2;
        this.updateTopScore();
        this.placePill();
    }

    private dropActiveOneRow(): void {
        if (!this.pill) return;

        const test = this.pill.clone();
        test.moveDown();

        if (this.canMove(test)) {
            this.pill.moveDown();
        } else {
            this.placePill();
        }
    }

    private placePill(): void {
        if (!this.pill) return;

        const pairId = this.nextPairId++;
        for (const segment of this.pill.getSegmentData()) {
            this.grid[segment.y][segment.x].setPill(segment.color, segment.shape, pairId);
        }

        this.pill = null;
        this.lockedDrop = false;
        this.repairLinks();

        if (this.removeMatches() > 0) {
            this.resolving = true;
            this.resolveTick = 0;
        } else {
            this.finishTurn();
        }
    }

    private finishTurn(): void {
        this.updateUI();

        if (this.countViruses() === 0) {
            this.state = 'stageComplete';
            this.showStageComplete();
            return;
        }

        this.spawnPill();
    }

    private removeMatches(): number {
        const marked = this.findMatches();
        let removed = 0;
        let virusesRemoved = 0;
        const clearingCells: ClearingCell[] = [];
        const virusColors = new Set<CellColor>();

        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (!marked[y][x]) continue;
                const cell = this.grid[y][x];
                if (cell.isEmpty) continue;
                const color = cell.color;
                if (color === '') continue;

                if (cell.isVirus) {
                    virusesRemoved++;
                    virusColors.add(color);
                }
                clearingCells.push({ x, y });
                removed++;
            }
        }

        if (removed === 0) return 0;

        this.clearingCells = clearingCells;
        this.clearingTick = 0;
        this.score += virusesRemoved * 100;
        this.updateTopScore();
        this.updateUI();
        if (virusColors.size > 0) {
            this.callbacks.onVirusesCleared?.([...virusColors]);
        }
        return removed;
    }

    private updateClearingMatches(): void {
        this.clearingTick++;
        let finished = true;

        for (let i = 0; i < this.clearingCells.length; i++) {
            const clearingCell = this.clearingCells[i];
            const cell = this.grid[clearingCell.y][clearingCell.x];
            const localTick = this.clearingTick - i * CLEARING_STAGGER_FRAMES;

            if (localTick < 0) {
                finished = false;
                continue;
            }

            if (cell.isEmpty) continue;

            if (localTick < CLEARING_X_FRAMES) {
                cell.setClearingImage();
                finished = false;
            } else if (localTick < CLEARING_X_FRAMES + CLEARING_EMPTY_FRAMES) {
                cell.setClearingEmptyImage();
                finished = false;
            } else {
                cell.clear();
            }
        }

        if (finished) {
            this.finishClearingMatches();
        }
    }

    private finishClearingMatches(): void {
        for (const cell of this.clearingCells) {
            this.grid[cell.y][cell.x].clear();
        }

        this.clearingCells = [];
        this.clearingTick = 0;
        this.repairLinks();
        this.updateUI();
    }

    private findMatches(): boolean[][] {
        const marked = this.createMarkGrid();

        for (let y = 0; y < ROWS; y++) {
            let x = 0;
            while (x < COLS) {
                const color = this.grid[y][x].color;
                if (color === '') {
                    x++;
                    continue;
                }

                let end = x + 1;
                while (end < COLS && this.grid[y][end].color === color) end++;

                if (end - x >= 4) {
                    for (let markX = x; markX < end; markX++) {
                        marked[y][markX] = true;
                    }
                }

                x = end;
            }
        }

        for (let x = 0; x < COLS; x++) {
            let y = 0;
            while (y < ROWS) {
                const color = this.grid[y][x].color;
                if (color === '') {
                    y++;
                    continue;
                }

                let end = y + 1;
                while (end < ROWS && this.grid[end][x].color === color) end++;

                if (end - y >= 4) {
                    for (let markY = y; markY < end; markY++) {
                        marked[markY][x] = true;
                    }
                }

                y = end;
            }
        }

        return marked;
    }

    private applyGravityStep(): boolean {
        this.repairLinks();
        const fallingGroups = this.collectPillGroups().filter((group) => this.canGroupFall(group));
        if (fallingGroups.length === 0) return false;

        const movingCells: PillCellSnapshot[] = [];
        for (const group of fallingGroups) {
            for (const cell of group) {
                movingCells.push(cell);
            }
        }
        for (const cell of movingCells) {
            this.grid[cell.y][cell.x].clear();
        }

        for (const cell of movingCells) {
            this.grid[cell.y + 1][cell.x].setPill(cell.color, cell.shape, cell.pairId);
        }

        this.repairLinks();
        return true;
    }

    private collectPillGroups(): PillCellSnapshot[][] {
        const seen = new Set<string>();
        const groups: PillCellSnapshot[][] = [];

        for (let y = ROWS - 1; y >= 0; y--) {
            for (let x = 0; x < COLS; x++) {
                const cell = this.grid[y][x];
                const key = this.key(x, y);
                if (!cell.isPill || seen.has(key)) continue;

                if (cell.pairId !== null) {
                    const pair = this.findPair(cell.pairId);
                    if (pair.length === 2) {
                        for (const pairCell of pair) seen.add(this.key(pairCell.x, pairCell.y));
                        groups.push(pair);
                        continue;
                    }
                }

                seen.add(key);
                groups.push([this.snapshotCell(x, y)]);
            }
        }

        return groups;
    }

    private canGroupFall(group: PillCellSnapshot[]): boolean {
        const groupKeys = new Set(group.map((cell) => this.key(cell.x, cell.y)));

        for (const cell of group) {
            const nextY = cell.y + 1;
            if (nextY >= ROWS) return false;
            if (groupKeys.has(this.key(cell.x, nextY))) continue;
            if (!this.grid[nextY][cell.x].isEmpty) return false;
        }

        return true;
    }

    private repairLinks(): void {
        const pairs = new Map<number, PillCellSnapshot[]>();

        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                const cell = this.grid[y][x];
                if (!cell.isPill || cell.pairId === null) continue;

                const cells = pairs.get(cell.pairId) || [];
                cells.push(this.snapshotCell(x, y));
                pairs.set(cell.pairId, cells);
            }
        }

        for (const [pairId, pair] of pairs) {
            if (pair.length !== 2) {
                for (const cell of pair) {
                    this.grid[cell.y][cell.x].setPill(cell.color, 'single', null);
                }
                continue;
            }

            const [a, b] = pair;
            if (a.y === b.y && Math.abs(a.x - b.x) === 1) {
                const left = a.x < b.x ? a : b;
                const right = a.x < b.x ? b : a;
                this.grid[left.y][left.x].setPill(left.color, 'left', pairId);
                this.grid[right.y][right.x].setPill(right.color, 'right', pairId);
            } else if (a.x === b.x && Math.abs(a.y - b.y) === 1) {
                const up = a.y < b.y ? a : b;
                const down = a.y < b.y ? b : a;
                this.grid[up.y][up.x].setPill(up.color, 'up', pairId);
                this.grid[down.y][down.x].setPill(down.color, 'down', pairId);
            } else {
                this.grid[a.y][a.x].setPill(a.color, 'single', null);
                this.grid[b.y][b.x].setPill(b.color, 'single', null);
            }
        }
    }

    private findPair(pairId: number): PillCellSnapshot[] {
        const result: PillCellSnapshot[] = [];

        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                const cell = this.grid[y][x];
                if (cell.isPill && cell.pairId === pairId) {
                    result.push(this.snapshotCell(x, y));
                }
            }
        }

        return result;
    }

    private snapshotCell(x: number, y: number): PillCellSnapshot {
        const cell = this.grid[y][x];
        return {
            x,
            y,
            color: cell.color as CellColor,
            shape: cell.shape,
            pairId: cell.pairId
        };
    }

    private wouldCreateMatch(x: number, y: number, color: CellColor): boolean {
        return this.lineLength(x, y, color, 1, 0) >= 4 || this.lineLength(x, y, color, 0, 1) >= 4;
    }

    private lineLength(x: number, y: number, color: CellColor, dx: number, dy: number): number {
        let length = 1;
        length += this.countColorInDirection(x, y, color, dx, dy);
        length += this.countColorInDirection(x, y, color, -dx, -dy);
        return length;
    }

    private countColorInDirection(
        x: number,
        y: number,
        color: CellColor,
        dx: number,
        dy: number
    ): number {
        let count = 0;
        let cx = x + dx;
        let cy = y + dy;

        while (cx >= 0 && cx < COLS && cy >= 0 && cy < ROWS && this.grid[cy][cx].color === color) {
            count++;
            cx += dx;
            cy += dy;
        }

        return count;
    }

    private emptyCellsInVirusZone(minY: number): { x: number, y: number }[] {
        const cells = [];
        for (let y = minY; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (this.grid[y][x].isEmpty) cells.push({ x, y });
            }
        }
        return cells;
    }

    private createMarkGrid(): boolean[][] {
        const marked: boolean[][] = [];
        for (let y = 0; y < ROWS; y++) {
            marked[y] = [];
            for (let x = 0; x < COLS; x++) {
                marked[y][x] = false;
            }
        }
        return marked;
    }

    private updateTopScore(): void {
        if (this.score <= this.top) return;
        this.top = this.score;
        localStorage.setItem('dr_mario_top', String(this.top));
    }

    private renderNextPill(): void {
        const canvas = document.getElementById('nextCanvas') as HTMLCanvasElement | null;
        if (!canvas) return;

        canvas.width = 48;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const pill = new Pill(0, 0, this.nextColors[0], this.nextColors[1]);
        pill.drawAt(ctx, 8, 4);
    }

    private showGameOver(): void {
        const el = document.getElementById('gameOverScreen');
        if (el) el.style.display = 'block';
    }

    private showStageComplete(): void {
        const el = document.getElementById('stageScreen');
        if (el) el.style.display = 'block';
    }

    private showPause(show: boolean): void {
        const el = document.getElementById('pauseScreen');
        if (el) el.style.display = show ? 'block' : 'none';
    }

    private hideOverlays(): void {
        const ids = ['gameOverScreen', 'stageScreen', 'pauseScreen'];
        for (const id of ids) {
            const el = document.getElementById(id);
            if (el) el.style.display = 'none';
        }
    }

    private key(x: number, y: number): string {
        return `${x},${y}`;
    }
}

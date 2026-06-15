import { Pill } from './Pill';
import { CellColor, IAnimation } from './types';

const COLOR_PREFIX: Record<CellColor, string> = {
    blue: 'bl',
    brown: 'br',
    yellow: 'yl'
};

interface HandPieceFrame {
    src: string;
    x: number;
    y: number;
}

interface HandFrame {
    pieces: HandPieceFrame[];
    duration: number;
}

/**
 * Prosta animacja obrazka, która podmienia kolejne pliki PNG.
 */
export class ImageSequenceAnimator implements IAnimation {
    protected element: HTMLImageElement;
    private frames: string[];
    private frameDuration: number;
    private tick: number;
    private frameIndex: number;

    constructor(element: HTMLImageElement, frames: string[], frameDuration: number) {
        this.element = element;
        this.frames = frames;
        this.frameDuration = frameDuration;
        this.tick = 0;
        this.frameIndex = 0;
        this.element.src = this.frames[0];
    }

    update(): void {
        this.tick++;
        if (this.tick < this.frameDuration) return;

        this.tick = 0;
        this.frameIndex = (this.frameIndex + 1) % this.frames.length;
        this.element.src = this.frames[this.frameIndex];
    }
}

/**
 * Animuje doktora poza canvasem: ruch ręki przy rzucaniu i pozę game over.
 */
export class VirusAnimator extends ImageSequenceAnimator {
    private hitTicks: number;
    private removed: boolean;

    constructor(element: HTMLImageElement, frames: string[], frameDuration: number) {
        super(element, frames, frameDuration);
        this.hitTicks = 0;
        this.removed = false;
    }

    hit(): void {
        this.hitTicks = 0;
        this.removed = true;
        this.element.style.visibility = 'hidden';
    }

    reset(): void {
        this.hitTicks = 0;
        this.removed = false;
        this.element.style.visibility = 'visible';
    }

    update(): void {
        if (this.removed) return;

        super.update();

        if (this.hitTicks <= 0) return;

        this.hitTicks--;
        this.element.style.visibility = this.hitTicks > 0 ? 'hidden' : 'visible';

        if (this.hitTicks === 0) {
            this.element.style.visibility = 'visible';
        }
    }
}

export class DoctorAnimator implements IAnimation {
    private stage: HTMLElement;
    private layer: HTMLElement;
    private pieces: HTMLImageElement[];
    private frames: HandFrame[];
    private frameIndex: number;
    private startedAt: number;
    private throwing: boolean;

    constructor(stage: HTMLElement, layer: HTMLElement) {
        this.stage = stage;
        this.layer = layer;
        this.pieces = [];
        this.frameIndex = 0;
        this.startedAt = 0;
        this.throwing = false;
        this.frames = [
            {
                duration: 360,
                pieces: [
                    this.piece('up_1.png', 9, 7),
                    this.piece('up_2.png', 16, 31),
                    this.piece('up_3.png', 35, 31)
                ]
            },
            {
                duration: 120,
                pieces: [
                    this.piece('middle11.png', 23, 40),
                    this.piece('middle12.png', 47, 44)
                ]
            },
            {
                duration: 90,
                pieces: [
                    this.piece('middle21.png', 49, 52),
                    this.piece('middle22.png', 72, 56)
                ]
            },
            {
                duration: 70,
                pieces: [
                    this.piece('down_1.png', 65, 67),
                    this.piece('down_2.png', 88, 79)
                ]
            }
        ];

        for (let i = 0; i < 3; i++) {
            const img = document.createElement('img');
            img.className = 'doctorHandPiece';
            img.alt = '';
            img.style.display = 'none';
            this.layer.appendChild(img);
            this.pieces.push(img);
        }
    }

    /**
     * Uruchamia krótką animację podniesienia ręki.
     */
    triggerThrow(): void {
        if (this.stage.classList.contains('is-game-over')) return;

        this.throwing = true;
        this.frameIndex = 0;
        this.startedAt = performance.now();
        this.stage.classList.add('is-throwing');
        this.renderFrame();
    }

    /**
     * Przełącza doktora na grafikę używaną przy końcu gry.
     */
    showGameOver(): void {
        this.throwing = false;
        this.stage.classList.remove('is-throwing');
        this.stage.classList.add('is-game-over');
        this.hidePieces();
    }

    reset(): void {
        this.throwing = false;
        this.stage.classList.remove('is-throwing', 'is-game-over');
        this.hidePieces();
    }

    update(): void {
        if (!this.throwing) return;

        const elapsed = performance.now() - this.startedAt;
        let timeAtFrame = 0;

        for (let i = 0; i < this.frames.length; i++) {
            timeAtFrame += this.frames[i].duration;
            if (elapsed < timeAtFrame) {
                if (this.frameIndex !== i) {
                    this.frameIndex = i;
                    this.renderFrame();
                }
                return;
            }
        }

        this.throwing = false;
        this.stage.classList.remove('is-throwing');
        this.hidePieces();
    }

    private piece(file: string, x: number, y: number): HandPieceFrame {
        return { src: `./img/hands_clean/${file}`, x, y };
    }

    private renderFrame(): void {
        const frame = this.frames[this.frameIndex];

        for (let i = 0; i < this.pieces.length; i++) {
            const img = this.pieces[i];
            const piece = frame.pieces[i];

            if (!piece) {
                img.style.display = 'none';
                continue;
            }

            img.src = piece.src;
            img.style.left = `${piece.x}px`;
            img.style.top = `${piece.y}px`;
            img.style.display = 'block';
        }
    }

    private hidePieces(): void {
        for (const img of this.pieces) {
            img.style.display = 'none';
        }
    }
}

/**
 * Rysuje tabletkę lecącą z ręki doktora do studni.
 */
export class ThrowPillAnimator implements IAnimation {
    private canvas: HTMLCanvasElement;
    private ctx: CanvasRenderingContext2D;
    private pill: Pill | null;
    private startedAt: number;
    private holdDuration: number;
    private duration: number;

    constructor(canvas: HTMLCanvasElement) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d')!;
        this.canvas.width = 32;
        this.canvas.height = 16;
        this.ctx.imageSmoothingEnabled = false;
        this.pill = null;
        this.startedAt = 0;
        this.holdDuration = 260;
        this.duration = 650;
        this.canvas.style.display = 'none';
    }

    /**
     * Startuje animację lotu tabletki.
     * @param color1 Kolor pierwszej połówki.
     * @param color2 Kolor drugiej połówki.
     */
    start(color1: CellColor, color2: CellColor): void {
        this.pill = new Pill(0, 0, color1, color2);
        this.startedAt = performance.now();
        this.canvas.style.display = 'block';
        this.canvas.style.left = '486px';
        this.canvas.style.top = '50px';
        this.canvas.style.transform = 'rotate(0deg)';
        this.drawPill();
    }

    update(): void {
        if (!this.pill) return;

        const elapsed = performance.now() - this.startedAt;
        const flightElapsed = Math.max(0, elapsed - this.holdDuration);
        const progress = Math.min(1, flightElapsed / this.duration);
        const eased = 1 - Math.pow(1 - progress, 2);
        const arc = Math.sin(progress * Math.PI) * 64;
        const x = this.lerp(486, 316, eased);
        const y = this.lerp(50, 57, eased) - arc;
        const rotation = this.lerp(0, -420, progress);

        this.canvas.style.left = `${x}px`;
        this.canvas.style.top = `${y}px`;
        this.canvas.style.transform = `rotate(${rotation}deg)`;
        this.drawPill();

        if (elapsed >= this.holdDuration + this.duration) {
            this.pill = null;
            this.canvas.style.display = 'none';
        }
    }

    private drawPill(): void {
        if (!this.pill) return;
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.pill.drawAt(this.ctx, 0, 0);
    }

    private lerp(start: number, end: number, amount: number): number {
        return start + (end - start) * amount;
    }
}

/**
 * Tworzy animator tańczącego wirusa w lupie.
 * @param color Kolor wirusa.
 * @param element Element img, w którym mają zmieniać się klatki.
 * @returns Animator dla wskazanego wirusa.
 */
export function createVirusAnimator(color: CellColor, element: HTMLImageElement): VirusAnimator {
    const prefix = COLOR_PREFIX[color];
    return new VirusAnimator(
        element,
        [
            `./img/lupa/${prefix}/1.png`,
            `./img/lupa/${prefix}/2.png`,
            `./img/lupa/${prefix}/3.png`,
            `./img/lupa/${prefix}/4.png`
        ],
        14
    );
}

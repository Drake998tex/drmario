import { IDrawable, IMovable, IColored, CellColor, PillShape, RotationState, RotationStep } from './types';

const CELL_SIZE = 16;
const COLOR_PREFIX: Record<CellColor, string> = {
    blue: 'bl',
    brown: 'br',
    yellow: 'yl'
};

/**
 * Dane jednego segmentu tabletki potrzebne do rysowania i zapisu na planszy.
 */
export interface SegmentData {
    x: number;
    y: number;
    color: CellColor;
    shape: Exclude<PillShape, 'single'>;
    imgSrc: string;
}

/**
 * Aktywna tabletka sterowana przez gracza.
 * Tabletka ma dwa kolory i cztery stany obrotu.
 */
export class Pill implements IDrawable, IMovable, IColored {
    x: number;
    y: number;
    color: string;
    color1: CellColor;
    color2: CellColor;
    rotationState: RotationState;
    private static imageCache = new Map<string, HTMLImageElement>();

    /**
     * @param x Kolumna lewego albo górnego segmentu.
     * @param y Wiersz lewego albo górnego segmentu.
     * @param color1 Kolor pierwszego segmentu.
     * @param color2 Kolor drugiego segmentu.
     */
    constructor(x: number, y: number, color1: CellColor, color2: CellColor) {
        this.x = x;
        this.y = y;
        this.color = color1;
        this.color1 = color1;
        this.color2 = color2;
        this.rotationState = 0;
    }

    clone(): Pill {
        const pill = new Pill(this.x, this.y, this.color1, this.color2);
        pill.rotationState = this.rotationState;
        return pill;
    }

    /**
     * Zwraca oba segmenty tabletki z uwzględnieniem aktualnego obrotu.
     * @returns Tablica dwóch segmentów tabletki.
     */
    getSegmentData(): SegmentData[] {
        switch (this.rotationState) {
            case 0:
                return [
                    this.createSegment(this.x, this.y, this.color1, 'left'),
                    this.createSegment(this.x + 1, this.y, this.color2, 'right')
                ];
            case 1:
                return [
                    this.createSegment(this.x, this.y, this.color1, 'up'),
                    this.createSegment(this.x, this.y + 1, this.color2, 'down')
                ];
            case 2:
                return [
                    this.createSegment(this.x, this.y, this.color2, 'left'),
                    this.createSegment(this.x + 1, this.y, this.color1, 'right')
                ];
            case 3:
                return [
                    this.createSegment(this.x, this.y, this.color2, 'up'),
                    this.createSegment(this.x, this.y + 1, this.color1, 'down')
                ];
        }
    }

    getSegments(): { x: number, y: number, color: CellColor }[] {
        return this.getSegmentData().map((segment) => ({
            x: segment.x,
            y: segment.y,
            color: segment.color
        }));
    }

    moveLeft(): void {
        this.x--;
    }

    moveRight(): void {
        this.x++;
    }

    moveDown(): void {
        this.y++;
    }

    /**
     * Obraca tabletkę w lewo albo w prawo.
     * @param step Kierunek obrotu: 1 w prawo, -1 w lewo.
     */
    rotate(step: RotationStep = 1): void {
        const nextState = (this.rotationState + step + 4) % 4;
        this.rotationState = nextState as RotationState;
    }

    draw(ctx: CanvasRenderingContext2D): void {
        this.drawAt(ctx, 0, 0);
    }

    drawAt(ctx: CanvasRenderingContext2D, offsetX: number, offsetY: number): void {
        for (const segment of this.getSegmentData()) {
            const image = this.getImage(segment.imgSrc);
            const x = offsetX + segment.x * CELL_SIZE;
            const y = offsetY + segment.y * CELL_SIZE;

            if (image.complete && image.naturalWidth > 0) {
                ctx.drawImage(image, x, y, CELL_SIZE, CELL_SIZE);
            } else {
                ctx.fillStyle = segment.color;
                ctx.fillRect(x + 1, y + 1, CELL_SIZE - 2, CELL_SIZE - 2);
            }
        }
    }

    private createSegment(
        x: number,
        y: number,
        color: CellColor,
        shape: Exclude<PillShape, 'single'>
    ): SegmentData {
        return {
            x,
            y,
            color,
            shape,
            imgSrc: `./img/${COLOR_PREFIX[color]}_${shape}.png`
        };
    }

    private getImage(src: string): HTMLImageElement {
        let image = Pill.imageCache.get(src);
        if (!image) {
            image = new Image();
            image.src = src;
            Pill.imageCache.set(src, image);
        }
        return image;
    }
}

import { IDrawable, IColored, CellColor, CellKind, PillShape } from './types';

const CELL_SIZE = 16;
const COLOR_PREFIX: Record<CellColor, string> = {
    blue: 'bl',
    brown: 'br',
    yellow: 'yl'
};

/**
 * Pojedyncze pole w studni Dr. Mario.
 * Może być puste, zawierać wirusa albo fragment tabletki.
 */
export class Cell implements IDrawable, IColored {
    x: number;
    y: number;
    color: CellColor | '';
    kind: CellKind;
    shape: PillShape;
    pairId: number | null;
    private img: HTMLImageElement | null;
    private static imageCache = new Map<string, HTMLImageElement>();

    /**
     * @param x Kolumna pola.
     * @param y Wiersz pola.
     */
    constructor(x: number, y: number) {
        this.x = x;
        this.y = y;
        this.color = '';
        this.kind = 'empty';
        this.shape = 'single';
        this.pairId = null;
        this.img = null;
    }

    get isEmpty(): boolean {
        return this.kind === 'empty';
    }

    get isVirus(): boolean {
        return this.kind === 'virus';
    }

    get isPill(): boolean {
        return this.kind === 'pill';
    }

    setImage(src: string): void {
        let image = Cell.imageCache.get(src);
        if (!image) {
            image = new Image();
            image.src = src;
            Cell.imageCache.set(src, image);
        }
        this.img = image;
    }

    /**
     * Ustawia w polu wirusa danego koloru.
     * @param color Kolor wirusa.
     */
    setVirus(color: CellColor): void {
        this.kind = 'virus';
        this.color = color;
        this.shape = 'single';
        this.pairId = null;
        this.setImage(`./img/covid_${color}.png`);
    }

    /**
     * Ustawia w polu fragment tabletki.
     * @param color Kolor fragmentu.
     * @param shape Kształt grafiki tabletki.
     * @param pairId Numer pary, jeśli fragment ma połączenie z drugim fragmentem.
     */
    setPill(color: CellColor, shape: PillShape = 'single', pairId: number | null = null): void {
        this.kind = 'pill';
        this.color = color;
        this.shape = shape;
        this.pairId = pairId;

        const fileShape = shape === 'single' ? 'dot' : shape;
        this.setImage(`./img/${COLOR_PREFIX[color]}_${fileShape}.png`);
    }

    /**
     * Pokazuje grafikę zbijania przed wyczyszczeniem pola.
     */
    setClearingImage(): void {
        if (this.color === '') return;
        this.setImage(`./img/${COLOR_PREFIX[this.color]}_x.png`);
    }

    setClearingEmptyImage(): void {
        if (this.color === '') return;
        this.setImage(`./img/${COLOR_PREFIX[this.color]}_o.png`);
    }

    clear(): void {
        this.kind = 'empty';
        this.color = '';
        this.shape = 'single';
        this.pairId = null;
        this.img = null;
    }

    draw(ctx: CanvasRenderingContext2D): void {
        if (this.isEmpty) return;

        if (this.img && this.img.complete && this.img.naturalWidth > 0) {
            ctx.drawImage(this.img, this.x * CELL_SIZE, this.y * CELL_SIZE, CELL_SIZE, CELL_SIZE);
            return;
        }

        ctx.fillStyle = this.color || '#fff';
        ctx.fillRect(this.x * CELL_SIZE + 1, this.y * CELL_SIZE + 1, CELL_SIZE - 2, CELL_SIZE - 2);
    }
}

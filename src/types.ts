/** Obiekt, który potrafi narysować się na canvasie. */
export interface IDrawable {
    draw(ctx: CanvasRenderingContext2D): void;
}

/** Obiekt, którym można poruszać i obracać. */
export interface IMovable {
    moveLeft(): void;
    moveRight(): void;
    moveDown(): void;
    rotate(step?: RotationStep): void;
}

/** Obiekt posiadający kolor. */
export interface IColored {
    color: string;
}

/** Obiekt aktualizowany w każdej klatce gry. */
export interface IAnimation {
    update(): void;
}

export type CellColor = 'blue' | 'brown' | 'yellow';
export type CellKind = 'empty' | 'virus' | 'pill';
export type PillShape = 'single' | 'left' | 'right' | 'up' | 'down';
export type RotationState = 0 | 1 | 2 | 3;
export type RotationStep = 1 | -1;

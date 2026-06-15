import { Board } from './Board';
import { createVirusAnimator, DoctorAnimator, ThrowPillAnimator } from './Animation';
import { CellColor, IAnimation } from './types';

type HoldAction = 'left' | 'right' | 'down';
type Action = HoldAction | 'rotateLeft' | 'rotateRight' | 'drop' | 'pause' | 'restart' | 'confirm';

const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
const doctorAnimator = new DoctorAnimator(
    document.getElementById('doctorStage') as HTMLElement,
    document.getElementById('doctorHandLayer') as HTMLElement
);
const throwPillAnimator = new ThrowPillAnimator(document.getElementById('throwPillCanvas') as HTMLCanvasElement);
const virusAnimators = {
    blue: createVirusAnimator('blue', document.getElementById('lupaBlue') as HTMLImageElement),
    brown: createVirusAnimator('brown', document.getElementById('lupaBrown') as HTMLImageElement),
    yellow: createVirusAnimator('yellow', document.getElementById('lupaYellow') as HTMLImageElement)
} satisfies Record<CellColor, IAnimation & { hit(): void; reset(): void }>;

const ambientAnimations: IAnimation[] = [
    virusAnimators.blue,
    virusAnimators.brown,
    virusAnimators.yellow,
    doctorAnimator,
    throwPillAnimator
];

const board = new Board(canvas, {
    onPillSpawned(color1, color2) {
        doctorAnimator.triggerThrow();
        throwPillAnimator.start(color1, color2);
    },
    onVirusesCleared(colors) {
        for (const color of colors) {
            virusAnimators[color].hit();
        }
    },
    onGameOver() {
        doctorAnimator.showGameOver();
    },
    onStageStarted() {
        doctorAnimator.reset();
        for (const animator of Object.values(virusAnimators)) {
            animator.reset();
        }
    }
});

const held: Record<HoldAction, boolean> = {
    left: false,
    right: false,
    down: false
};

const holdFrames: Record<HoldAction, number> = {
    left: 0,
    right: 0,
    down: 0
};

document.addEventListener('keydown', (event: KeyboardEvent) => {
    const action = normalizeKey(event);
    if (!action) return;

    event.preventDefault();

    if (action === 'left' || action === 'right' || action === 'down') {
        if (!held[action]) {
            board.tryMove(action);
            holdFrames[action] = 0;
        }
        held[action] = true;
        return;
    }

    if (event.repeat) return;
    runAction(action);
});

document.addEventListener('keyup', (event: KeyboardEvent) => {
    const action = normalizeKey(event);
    if (action === 'left' || action === 'right' || action === 'down') {
        held[action] = false;
        holdFrames[action] = 0;
    }
});

document.addEventListener('visibilitychange', () => {
    if (document.hidden) board.pause();
});

function normalizeKey(event: KeyboardEvent): Action | null {
    const key = event.key.toLowerCase();

    if (key === 'arrowleft' || key === 'a') return 'left';
    if (key === 'arrowright' || key === 'd') return 'right';
    if (key === 'arrowdown' || key === 's') return 'down';
    if (key === 'arrowup' || key === 'w') return 'rotateLeft';
    if (key === 'shift' || key === 'x') return 'rotateRight';
    if (key === ' ') return 'drop';
    if (key === 'p' || key === 'escape') return 'pause';
    if (key === 'r') return 'restart';
    if (key === 'enter') return 'confirm';

    return null;
}

function runAction(action: Action): void {
    if (action === 'rotateLeft' || action === 'rotateRight' || action === 'drop') {
        board.tryMove(action);
    } else if (action === 'pause') {
        board.togglePause();
    } else if (action === 'restart') {
        board.newGame();
    } else if (action === 'confirm') {
        board.confirmAction();
    }
}

function handleHeldInput(): void {
    for (const action of Object.keys(held) as HoldAction[]) {
        if (!held[action]) continue;

        holdFrames[action]++;
        const delay = action === 'down' ? 3 : 12;
        const interval = action === 'down' ? 3 : 6;

        if (holdFrames[action] > delay && (holdFrames[action] - delay) % interval === 0) {
            board.tryMove(action);
        }
    }
}

function gameLoop(): void {
    handleHeldInput();
    for (const animation of ambientAnimations) {
        animation.update();
    }
    board.update();
    board.draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

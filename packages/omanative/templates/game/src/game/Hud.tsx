import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Kbd } from '@/components/ui/kbd';
import type { Button as GameButton } from './input';
import { useGame } from './state';
import { HOW_TO_PLAY } from './world';

function Keys({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="flex flex-row items-center gap-2">
      <div className="flex flex-row gap-1">
        {keys.map((k) => (
          <Kbd key={k}>{k}</Kbd>
        ))}
      </div>
      <span className="text-xs text-muted-foreground">{label}</span>
    </div>
  );
}

/** Score and best on top, and a card for the start, pause and game-over screens. */
export function Hud({ onPress }: { onPress: (button: GameButton) => void }) {
  const { phase, score, best } = useGame();
  const card = {
    ready: { title: '__APP_NAME__', text: HOW_TO_PLAY.text, action: 'Play' },
    paused: { title: 'Paused', text: 'Take a breather.', action: 'Resume' },
    over: { title: 'Game over', text: score >= best && score > 0 ? `New best: ${score}` : `Score ${score} · best ${best}`, action: 'Play again' },
    playing: null,
  }[phase];

  return (
    <>
      <div className="absolute left-0 right-0 top-0 flex flex-row items-start justify-between p-5">
        <span className="text-4xl font-bold text-foreground">{phase === 'ready' ? '' : score}</span>
        <span className="text-sm text-muted-foreground">best {best}</span>
      </div>
      {card && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/60">
          <Card className="w-96">
            <CardHeader>
              <CardTitle className="text-2xl">{card.title}</CardTitle>
              <CardDescription>{card.text}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <Button size="lg" onClick={() => onPress(phase === 'paused' ? 'pause' : 'start')}>
                {card.action}
              </Button>
              <div className="flex flex-col gap-2">
                <Keys keys={HOW_TO_PLAY.keys} label={HOW_TO_PLAY.keysLabel} />
                <Keys keys={['Enter']} label="play (A on a gamepad)" />
                <Keys keys={['Esc']} label="pause (Start)" />
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

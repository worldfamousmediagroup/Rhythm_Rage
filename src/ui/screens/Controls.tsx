import { ACTIONS, DEFAULT_PAD, PAD_LABELS, keyLabel } from '../../input/bindings';
import { app } from '../../engine/gameApp';

export function ControlsCard() {
  const [k1, k2] = app.input.keyBindings;
  const pad = DEFAULT_PAD as unknown as Record<string, number[] | number[][]>;
  const padText = (action: string, fam: 'playstation' | 'xbox') => {
    if (['Up', 'Down', 'Left', 'Right'].includes(action)) return 'D-pad / Left stick';
    const v = pad[action];
    if (!v) return '';
    if (action === 'Super') return `${PAD_LABELS[fam][6]} + ${PAD_LABELS[fam][7]} (or ${PAD_LABELS[fam][6]})`;
    return (v as number[]).map((i) => PAD_LABELS[fam][i]).join(' / ');
  };
  return (
    <div className="controls-card" data-testid="controls">
      <table>
        <thead>
          <tr>
            <th>ACTION</th>
            <th>P1 KEYBOARD</th>
            <th>P2 KEYBOARD</th>
            <th>PLAYSTATION</th>
            <th>XBOX</th>
          </tr>
        </thead>
        <tbody>
          {ACTIONS.map(({ action, label }) => (
            <tr key={action}>
              <td>{label}</td>
              <td>{k1[action].map(keyLabel).join(' / ')}</td>
              <td>{k2[action].map(keyLabel).join(' / ')}</td>
              <td>{padText(action, 'playstation')}</td>
              <td>{padText(action, 'xbox')}</td>
            </tr>
          ))}
          <tr>
            <td>Pause</td>
            <td>Esc</td>
            <td>Esc</td>
            <td>Options</td>
            <td>Menu</td>
          </tr>
        </tbody>
      </table>
      <div className="hint">
        Keyboard ghosting: many keyboards cannot register more than 3–4 keys at once. If inputs drop while two people share one keyboard, use a controller for one player.
      </div>
    </div>
  );
}

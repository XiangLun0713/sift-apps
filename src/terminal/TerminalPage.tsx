import { Row, Switch } from '../settingParts';

/** The switch, and what it means to turn it on. */
export function TerminalPage({ on, turn }: { on: boolean; turn(on: boolean): void }) {
  return (
    <div className="setpage">
      <h1>Terminal</h1>
      <Row
        name="Terminal"
        note="It runs any command with your rights, in your own copy of the repository, and only your keyboard reaches it. Turning it off ends whatever still runs in it. What macOS lets a program in it open, such as your Documents, it lets Sift open too."
      >
        <Switch name="Terminal" on={on} onChange={turn} />
      </Row>
    </div>
  );
}

#!/usr/bin/env python3
"""Keep the openclaw-weixin outbound session warm so it does not wedge after long idle.

The weixin adapter wedges in `send_attempt_started` after ~17-24h of outbound
silence; only an inbound message from the user reconciles it. Sending a small
heartbeat every few hours during daytime avoids hitting that idle window.
If a real notification (duty alert / checkin) went out within the last 3h, we
skip — real traffic already warmed the channel, no spam needed.
"""
import datetime, json, pathlib, subprocess, sys, time

ROOT = pathlib.Path(__file__).resolve().parents[1]
PRIVATE = ROOT / 'work/wechat-monitor'
CLI = '/usr/local/bin/openclaw'
TZ = datetime.timezone(datetime.timedelta(hours=8))
QUIET_SKIP_HOURS = 3  # skip heartbeat if a real send happened this recently


def main():
    config = json.loads((PRIVATE / 'config.json').read_text())
    state = json.loads((PRIVATE / 'state.json').read_text())
    now = time.time()
    latest = max(list(state.get('sent', {}).values()) +
                 list(state.get('checkins', {}).values()) + [0])
    if now - latest < QUIET_SKIP_HOURS * 3600:
        print('skipped: real send within %dh (%.1fh ago)' %
              (QUIET_SKIP_HOURS, (now - latest) / 3600))
        return
    clock = datetime.datetime.fromtimestamp(now, TZ).strftime('%H:%M')
    msg = f'（保活）{clock} 微信提醒通道正常，菁英工作台在线。若长时间没有值班消息，说明今天无人触发提醒。'
    p = subprocess.run(
        [CLI, 'message', 'send', '--channel', 'openclaw-weixin',
         '--account', config['account'], '--target', config['target'],
         '--message', msg, '--json'],
        capture_output=True, text=True, timeout=55)
    if p.returncode:
        print('heartbeat FAILED (rc=%d): %s' % (p.returncode, (p.stderr or p.stdout)[-300:]))
        sys.exit(1)
    print('heartbeat sent at', clock)


if __name__ == '__main__':
    main()

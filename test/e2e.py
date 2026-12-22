"""Browser walkthrough: python3 test/e2e.py [screenshot-dir]. Needs Python Playwright with Chromium."""
import json, os, pathlib, subprocess, sys, time, urllib.request
from playwright.sync_api import sync_playwright, expect
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else None
FONTS = os.environ.get('BOOKD_FONTS')  # optional folder of local fonts, for machines without Google Fonts
PORT = '3111'; URL = f'http://localhost:{PORT}/'; done = []; problems = []
def ok(m): done.append(m); print('ok  ', m)
def shot(p, n, full=False):
    if OUT: p.wait_for_timeout(280); p.screenshot(path=str(OUT / f'{n}.png'), full_page=full)
def new(b, who=None, w=390):
    c = b.new_context(viewport={'width': w, 'height': 844}, timezone_id='America/Toronto', permissions=['clipboard-read', 'clipboard-write'])
    if FONTS:
        f = lambda n: pathlib.Path(FONTS, n).read_bytes()
        c.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(content_type='text/css', body='@font-face{font-family:"Source Serif 4";font-weight:200 900;src:url(https://fonts.gstatic.com/serif.woff2)}@font-face{font-family:Rubik;font-weight:300 900;src:url(https://fonts.gstatic.com/rubik.woff2)}'))
        c.route('**/fonts.gstatic.com/**', lambda r: r.fulfill(content_type='font/woff2', headers={'access-control-allow-origin': '*'}, body=f('serif.woff2' if 'serif' in r.request.url else 'rubik.woff2')))
    p = c.new_page(); p.on('pageerror', lambda e: problems.append(str(e)))
    p.goto(URL); p.wait_for_selector('.gate')
    if who: p.click(f'[data-u="{who}"]'); p.wait_for_selector('.tabs')
    return p
def tab(p, t): p.click(f'.tabs [data-to={t}]')
def tap(p, text, scope=None):
    scope = scope or ('dialog' if p.locator('dialog[open]').count() else 'body')
    p.locator(scope).get_by_role('button', name=text, exact=text == 'Close').first.click(timeout=4000)

def main(b):
    # --- member, signing in with the password form ---
    p = new(b); shot(p, '00-signin')
    p.fill('#si-user', 'claude-test'); p.fill('#si-pw', 'not-the-password'); tap(p, 'Sign in')
    expect(p.locator('.gate .err')).to_contain_text("don't match"); ok('wrong password is refused')
    pw = next(l for l in (ROOT / 'server.js').read_text().splitlines() if 'const DEMO_PASSWORD' in l).split("'")[1]
    p.fill('#si-pw', pw); tap(p, 'Sign in'); p.wait_for_selector('.tabs')
    expect(p.locator('.now h2')).to_have_text('The Correspondent'); expect(p.locator('.meet h2')).to_have_text('Thursday, December 24'); expect(p.locator('.meet')).to_contain_text('7:00 p.m.')
    ok('claude-test signs in, is reading The Correspondent, next meeting Thursday, December 24, 7:00 p.m.')
    shot(p, '01-home'); tap(p, "I'm in"); expect(p.locator('.meet')).to_contain_text('4 going'); ok('RSVP')
    tab(p, 'votes'); expect(p.locator('.count')).to_have_count(0); ok('counts hidden before voting'); shot(p, '02-vote')
    p.get_by_role('radio').nth(2).click(); shot(p, '03-vote-picked'); tap(p, 'Vote for Piranesi')
    expect(p.locator('.count')).to_have_count(4); expect(p.locator('.count').nth(2)).to_contain_text('3 votes'); expect(p.locator('.poll')).to_contain_text('6 of 8 voted'); expect(p.locator('.opt[aria-checked=true]')).to_have_count(1); expect(p.locator('.opt[aria-checked=true]')).to_contain_text('Piranesi'); ok('vote cast, counts appear (Piranesi 3), choice stays ticked'); shot(p, '04-voted', True)
    p.get_by_role('radio').nth(1).click(); tap(p, 'Change my vote to Orbital'); expect(p.locator('.count').nth(1)).to_contain_text('2 votes'); ok('vote changed')
    p.get_by_role('radio').nth(2).click(); tap(p, 'Change my vote to Piranesi'); expect(p.locator('.count').nth(2)).to_contain_text('3 votes')
    # nominate by typing (search cannot reach Open Library in this test)
    tap(p, 'Nominate'); p.fill('#bk-q', 'Beloved'); p.keyboard.press('Enter'); expect(p.locator('dialog')).to_contain_text("isn't answering"); shot(p, '05-search')
    tap(p, 'Type it in myself'); p.fill('#bk-a', 'Toni Morrison'); p.fill('#bk-b', 'A house in Ohio, haunted.'); p.fill('#bk-w', 'A classic <b>we</b> skipped'); shot(p, '06-nominate'); tap(p, 'Add to the ideas pile')
    expect(p.locator('.idea').last).to_contain_text('<b>we</b>'); ok('nominated a book; typed HTML shows as plain text')
    p.locator('.like').first.click(); expect(p.locator('.like').first).to_contain_text('5'); ok('me too')
    # rank
    tab(p, 'home'); tap(p, 'I finished it'); shot(p, '07-feel'); tap(p, 'Loved it'); shot(p, '08-versus'); p.click('[data-w=new]'); 
    if p.locator('[data-w=new]').count(): p.click('[data-w=old]')
    n = p.locator('.big-n').inner_text(); p.fill('#rk-note', 'Wrote three letters after this.'); shot(p, '09-placed'); tap(p, 'Save ranking')
    expect(p.locator('dialog')).to_contain_text('Bring tissues'); ok(f'ranked The Correspondent at number {n}; notes unlock after ranking'); shot(p, '10-book', True); tap(p, 'Close')
    tab(p, 'history'); shot(p, '11-history'); tap(p, 'My ranking'); expect(p.locator('.ranked')).to_have_count(6); shot(p, '12-ranking', True); ok('history and personal ranking')
    tab(p, 'you'); shot(p, '13-you', True); p.locator('.found', has_text='Second Helpings').get_by_role('button').click(); expect(p.locator('.where')).to_contain_text('Kensington'); ok('found and joined a public club')
    tab(p, 'history'); tap(p, 'My ranking'); expect(p.locator('.ranked')).to_have_count(0); ok('second club has its own empty ranking')
    p.click('.where'); shot(p, '14-switcher'); p.locator('dialog .clubcard', has_text='Roncesvalles').click(); expect(p.locator('.now h2')).to_have_text('The Correspondent'); ok('switched between clubs')
    expect(p.locator('.modbar')).to_have_count(0); ok('member sees no moderator tools')

    # --- moderator ---
    m = new(b, 'mara'); tab(m, 'votes'); tap(m, 'Change end time'); m.fill('#ex-at', '2027-01-05T20:00'); 
    tap(m, 'Save end time'); expect(m.locator('dialog[open]')).to_have_count(0); expect(m.locator('.poll')).to_contain_text(r'Closes in'); ok('moderator changed the end time')
    tap(m, 'End vote now'); shot(m, '15-end'); tap(m, 'End vote', 'dialog'); expect(m.locator('dialog h2')).to_have_text('Piranesi won'); shot(m, '16-result', True); ok('ended the vote early; summary shows Piranesi won'); tap(m, 'Share to the group chat'); expect(m.locator('.sharebox')).to_contain_text('has decided: Piranesi'); tap(m, 'Close')
    tab(m, 'home'); expect(m.locator('main')).to_contain_text('Up next'); ok('winner queued as up next')
    tab(m, 'votes'); tap(m, 'Start a book vote'); m.fill('#pl-theme', 'Cosy but sinister'); m.fill('#pl-note', 'February needs a mood.')
    m.locator('[data-do=opt-idea]').first.click(); m.locator('[data-do=opt-idea]').last.click()
    tap(m, 'Find a book'); tap(m, 'Type it in myself'); m.fill('#bk-t', 'We Have Always Lived in the Castle'); m.fill('#bk-a', 'Shirley Jackson'); m.fill('#bk-y', '1962'); m.fill('#bk-p', '146'); m.fill('#bk-b', 'Two sisters, one house, a sugar bowl.'); tap(m, 'Add to the vote')
    expect(m.locator('dialog .slot')).to_have_count(3); expect(m.locator('#pl-theme')).to_have_value('Cosy but sinister'); shot(m, '17-builder', True); m.evaluate("document.querySelector('#sheet').scrollTop=9999"); shot(m, '18-builder-end')
    tap(m, 'Start the vote'); expect(m.locator('dialog')).to_contain_text('Cosy but sinister'); shot(m, '19-share'); tap(m, 'Close'); ok('started a 3-book vote with theme, note and timer')
    tab(m, 'home'); tap(m, 'Vote on a date'); m.fill('#mp-p0', 'Cafe on the corner'); m.fill('#mp-p1', "Theo's"); shot(m, '20-dates'); tap(m, 'Start the vote'); expect(m.locator('dialog h2')).to_have_text('The vote is on'); tap(m, 'Close'); ok('started a date and place vote')
    tab(m, 'club'); tap(m, 'Invite people'); m.fill('#iv-to', 'dana@example.com, 416 555 0134'); shot(m, '21-invite'); tap(m, 'Create invites'); expect(m.locator('dialog .slot')).to_have_count(2)
    assert m.locator('a[href^="mailto:dana"]').count() == 1 and m.locator('a[href^="sms:+14165550134"]').count() == 1; shot(m, '22-send'); link = m.locator('[data-text]').first.get_attribute('data-text').split('here: ')[1]; tap(m, 'Close'); ok('email and text invites created')
    expect(m.get_by_role('switch')).to_have_attribute('aria-checked', 'true'); m.get_by_role('switch').click(); expect(m.get_by_role('switch')).to_have_attribute('aria-checked', 'false'); expect(m.locator('.clubhead')).to_contain_text('Private'); ok('chapter set to private'); shot(m, '23-modclub', True)

    # --- new person from the private invite ---
    c = b.new_context(viewport={'width': 390, 'height': 844}, timezone_id='America/Toronto'); d = c.new_page(); d.on('pageerror', lambda e: problems.append(str(e))); d.goto(link); d.wait_for_selector('.invited'); shot(d, '24-invited')
    d.fill('#su-name', 'Dana Petrov'); d.fill('#su-user', 'dana'); d.fill('#su-pw', 'test-only-value-1'); tap(d, 'Create account and join'); expect(d.locator('.where')).to_contain_text('Roncesvalles'); ok('invited person signs up from the link and lands in the private chapter')
    # date vote, two ticks
    tab(d, 'votes'); w = d.locator('.poll', has_text='When should we meet'); w.get_by_role('checkbox').nth(0).click(); w.get_by_role('checkbox').nth(1).click(); shot(d, '25-datevote'); tap(d, 'Vote for 2 options'); expect(w.locator('.count')).to_have_count(2); ok('date vote takes more than one pick')

    # --- owner ---
    o = new(b, 'june'); tab(o, 'club'); shot(o, '26-owner', True); tap(o, 'Add chapter'); o.fill('#ch-n', 'Junction'); o.fill('#ch-a', 'Tuesdays, by the tracks.'); tap(o, 'Add chapter', 'dialog'); expect(o.locator('.where')).to_contain_text('Junction'); ok('owner added a chapter')
    o.click('.where'); o.locator('dialog .clubcard', has_text='Roncesvalles').click()
    tap(o, 'Manage Theo Marchetti'); shot(o, '27-person'); tap(o, 'Make moderator'); expect(o.locator('dialog[open]')).to_have_count(0); expect(o.locator('.person', has_text='Theo Marchetti')).to_contain_text('Moderator'); ok('owner made Theo a moderator')
    tap(o, 'Manage Dana Petrov'); o.click('[data-all]'); tap(o, 'Remove Dana', 'dialog'); expect(o.locator('dialog[open]')).to_have_count(0); expect(o.locator('.person', has_text='Dana')).to_have_count(0); d.reload(); d.wait_for_selector('.tabs'); expect(d.locator('main')).not_to_contain_text('Roncesvalles'); ok('owner removed a person from the club; they lost access')
    tap(o, 'Edit club name'); o.fill('#c-n', 'Porch Light Society'); tap(o, 'Save changes'); expect(o.locator('.where')).to_contain_text('Porch Light Society'); ok('owner renamed the club')
    # wrap up
    tab(m, 'home'); m.reload(); m.wait_for_selector('.tabs'); tap(m, 'Wrap up this book'); tap(m, 'Wrap up', 'dialog'); expect(m.locator('.now h2')).to_have_text('Piranesi'); p.reload(); p.wait_for_selector('.tabs'); expect(p.locator('.now h2')).to_have_text('Piranesi'); ok("wrapping up moves the winner into place on claude-test's screen too")
    # start from nothing
    tab(d, 'you'); tap(d, 'Start a club'); d.fill('#c-n', 'Dana Reads'); d.fill('#c-cn', 'Mondays'); tap(d, 'Create club'); expect(d.locator('.where')).to_contain_text('Dana Reads'); tab(d, 'home'); shot(d, '28-new'); ok('new club from scratch')
    # narrow phone and wide screen: nothing spills sideways
    for wpx in (320, 390, 1100):
        q = new(b, 'mara', wpx)
        for t in ('home', 'votes', 'history', 'club', 'you'):
            tab(q, t); assert q.evaluate('document.documentElement.scrollWidth') <= wpx, (wpx, t)
        shot(q, f'29-w{wpx}')
    ok('no sideways scroll at 320, 390 and 1100 px')

env = {**os.environ, 'BOOKD_DEMO': '1', 'BOOKD_DB': ':memory:', 'PORT': PORT}
srv = subprocess.Popen(['node', 'server.js'], cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(50):
        try: urllib.request.urlopen(URL + 'api/state'); break
        except OSError: time.sleep(.1)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        expect.set_options(timeout=4000); main(b); b.close()
    assert not problems, problems
    print(f'\n{len(done)} checks passed, no page errors')
finally: srv.terminate()

"""End-to-end smoke test for the Geloina UI.

Run with a static server at the repo root:
    python3 -m http.server 8765 &
    python3 tests/e2e_smoke.py [base_url]
Uses the 7-prompt sample bank (?bank=sample) and an in-memory leaderboard (?lb=memory).
"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright, expect

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765'
ROOT = pathlib.Path(__file__).resolve().parent.parent
SAMPLE = json.loads((ROOT / 'data/genres/sample.json').read_text())
BY_TEXT = {p['text']: p for p in SAMPLE}
URL = f'{BASE}/index.html?bank=sample&lb=memory'
START = '2026-12-02T15:00:00Z'


WHEN = {'all-time': 'all-time', 'current': 'current', 'timeless': ''}


def an_answer(page, tier='alex'):
    text = page.locator('#prompt-text').inner_text().strip()
    p = BY_TEXT[text]
    chip = page.locator('#prompt-when')
    want = WHEN.get(p.get('when'), p.get('when'))
    if want:
        assert chip.is_visible() and chip.inner_text().strip().lower() == want, (text, chip.inner_text())
    else:
        assert chip.is_hidden(), text
    return next(a['name'] for a in p['answers'] if a['tier'] == tier)


def answer_and_next(page, value):
    page.fill('#answer', value)
    page.press('#answer', 'Enter')
    expect(page.locator('#reveal')).to_be_visible()
    page.click('#btn-next')


def run(width, height):
    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.clock.install(time=START)
        page.goto(URL)

        # Home
        expect(page.locator('#btn-daily')).to_be_visible()
        expect(page.locator('#btn-unlimited')).to_be_visible()
        assert page.evaluate('document.scrollingElement.scrollWidth') <= width, 'horizontal scroll on home'

        # Daily: prompt 1 with a 25 s timer
        page.click('#btn-daily')
        expect(page.locator('#prompt-count')).to_have_text('1/7')
        expect(page.locator('#timer')).to_have_text('25')

        # An accepted answer shows the tier card
        page.fill('#answer', an_answer(page, 'alex'))
        page.press('#answer', 'Enter')
        expect(page.locator('#reveal')).to_be_visible()
        expect(page.locator('#reveal-tier')).to_have_text('Alex')
        expect(page.locator('#reveal-meters')).to_contain_text('100 m')
        page.click('#btn-next')
        expect(page.locator('#prompt-count')).to_have_text('2/7')

        # A wrong guess keeps the prompt open and is listed
        page.fill('#answer', 'qqqqqq')
        page.press('#answer', 'Enter')
        expect(page.locator('#reveal')).to_be_hidden()
        expect(page.locator('#prompt-count')).to_have_text('2/7')
        expect(page.locator('#answer-feedback')).to_contain_text("isn't on the list")
        assert page.locator('#wrong-list li').count() == 1
        assert page.input_value('#answer') == ''

        # Timer expiry: typed text that isn't accepted is a miss
        page.fill('#answer', 'zzzzzz')
        page.clock.run_for(26000)
        expect(page.locator('#reveal')).to_be_visible()
        expect(page.locator('#reveal-tier')).to_have_text('Miss')
        expect(page.locator('#reveal-note')).to_contain_text('qqqqqq')
        page.click('#btn-next')

        # A gelo answer, a typo, then the rest
        page.fill('#answer', an_answer(page, 'gelo'))
        page.press('#answer', 'Enter')
        expect(page.locator('#reveal-tier')).to_have_text('One in a Gelo')
        page.click('#btn-next')
        # A typo: the corrected answer is put in the box to confirm, then sent
        an_answer(page, 'meelad')
        p = BY_TEXT[page.locator('#prompt-text').inner_text().strip()]
        right = next(a['name'] for a in p['answers'] if len(a['name']) >= 7 and a['name'].isalpha() and a['name'][-1] != a['name'][-2])
        typo = right[:-2] + right[-1] + right[-2]
        page.fill('#answer', typo)
        page.press('#answer', 'Enter')
        expect(page.locator('#answer-feedback')).to_contain_text('Did you mean')
        expect(page.locator('#answer')).to_have_value(right)
        expect(page.locator('#reveal')).to_be_hidden()
        page.press('#answer', 'Enter')
        expect(page.locator('#reveal')).to_be_visible()
        page.click('#btn-next')
        for _ in range(3):
            answer_and_next(page, an_answer(page, 'meelad'))

        # End screen
        expect(page.locator('#end')).to_be_visible()
        expect(page.locator('#end-total')).to_contain_text('m')
        assert page.locator('#end-rows .row').count() == 7
        assert page.locator('#end-rows .when-tag').count() == sum(1 for q in SAMPLE if q.get('when') not in (None, 'timeless'))
        assert page.evaluate('document.scrollingElement.scrollWidth') <= width, 'horizontal scroll on end'

        # Answer sheet: grouped by tier in order, own answer highlighted, search filters
        page.locator('#end-rows .row').first.click()
        expect(page.locator('#sheet')).to_be_visible()
        groups = page.locator('#sheet .tier-group h3').all_inner_texts()
        order = ['One in a Gelo', 'Ryan', 'Niall', 'Meelad', 'Triston', 'Alex']
        assert [g.split(' ')[0] for g in groups] == [o.split(' ')[0] for o in order if any(g.startswith(o) for g in groups)], groups
        assert page.locator('#sheet .mine').count() == 1
        before = page.locator('#sheet li:visible').count()
        page.fill('#sheet-search', 'zzzz-no-match')
        assert page.locator('#sheet li:visible').count() == 0 and before > 0
        page.click('#sheet-close')

        # Leaderboard: nickname is shown as text, not HTML
        page.fill('#nickname', '<b>Gel</b>')
        page.click('#btn-post')
        expect(page.locator('#board-rows')).to_contain_text('<b>Gel</b>')
        assert page.locator('#board-rows b').count() == 0

        # Share text copied
        page.click('#btn-share')
        expect(page.locator('#share-text')).to_contain_text('Geloina Daily 2026-12-02')

        # Reload: daily is locked for today
        page.reload()
        page.click('#btn-daily')
        expect(page.locator('#end')).to_be_visible()
        expect(page.locator('#daily-done')).to_be_visible()

        # Unlimited: a full dive, best score, next dive
        page.click('#btn-home')
        page.click('#btn-unlimited')
        for _ in range(7):
            answer_and_next(page, an_answer(page, 'ryan'))
        expect(page.locator('#end')).to_be_visible()
        expect(page.locator('#best')).to_contain_text('595')
        expect(page.locator('#record')).to_contain_text('595')
        page.click('#btn-again')
        expect(page.locator('#prompt-count')).to_have_text('1/7')

        assert not errors, errors
        browser.close()
        print(f'smoke {width}x{height}: OK')


if __name__ == '__main__':
    run(360, 740)
    run(1280, 800)

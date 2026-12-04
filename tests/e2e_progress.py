# Progress features end to end: lifetime distance unlocks cars and shows a toast.
# Run with a static server on :8765 (python3 -m http.server 8765).
from playwright.sync_api import sync_playwright, expect
from e2e_smoke import URL, an_answer

START = {'v': 1, 'streak': 0, 'bestStreak': 0, 'lastDaily': None, 'meters': 59000, 'dives': 3}


def play_unlimited_with(page, tier):
    page.click('#btn-unlimited')
    for _ in range(7):
        expect(page.locator('#prompt-card')).to_be_visible(timeout=15000)
        page.fill('#answer', an_answer(page, tier))
        page.press('#answer', 'Enter')
        expect(page.locator('#reveal')).to_be_visible()
        page.click('#btn-next')


def run():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': 390, 'height': 844})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(URL)
        page.evaluate(f"localStorage.clear(); localStorage.setItem('geloina:progress', JSON.stringify({START}))".replace('None', 'null'))
        page.reload()
        expect(page.locator('#btn-unlimited')).to_be_enabled()

        # Friends: your code, adding a friend, the friends tab
        page.click('#btn-board')
        page.click('#tab-friends')
        expect(page.locator('#friends-panel')).to_be_visible()
        mine = page.inner_text('#my-code')
        assert len(mine) == 6, mine
        page.fill('#friend-code', mine)
        page.click('#add-friend')
        expect(page.locator('#friend-status')).to_have_text("That's your own code.")
        page.fill('#friend-code', 'k7qx-2m')
        page.fill('#friend-name', 'Ryan')
        page.click('#add-friend')
        expect(page.locator('#friend-list li')).to_have_count(1)
        expect(page.locator('#friend-list li')).to_contain_text('Ryan K7QX2M')
        expect(page.locator('#board-modal-rows')).to_contain_text('None of your friends has posted today yet.')
        page.click('#board-close')

        # Unlimited categories: pick one, the button says so, dives still start
        page.click('#btn-cats')
        expect(page.locator('#cats')).to_be_visible()
        expect(page.locator('#cats-all')).to_have_attribute('aria-pressed', 'true')
        page.locator('#cats-list .chip').first.click()
        expect(page.locator('#cats-all')).to_have_attribute('aria-pressed', 'false')
        page.click('#cats-done')
        expect(page.locator('#btn-cats')).to_have_text('CATEGORY: SAMPLE')

        # Locked cars can't be picked
        page.click('#btn-garage')
        expect(page.locator('.car-opt[data-id="golf-r"]')).to_have_class('car-opt locked')
        page.click('#garage-done')

        # 7 One in a Gelo answers = 7 km: 59 km -> 66 km crosses the 65 km Golf R unlock
        play_unlimited_with(page, 'gelo')
        toast = page.locator('#toast')
        expect(toast).to_be_visible(timeout=15000)
        # First the badges (one toast), then the cars
        expect(toast).to_contain_text('BADGES EARNED')
        expect(toast).to_contain_text('Library Run')
        expect(toast).to_contain_text('NEW CAR UNLOCKED', timeout=15000)
        expect(toast).to_contain_text('VW Golf R')
        expect(page.locator('#end-lifetime')).to_contain_text('Lifetime: 66 km | Next car: Ford Fiesta ST at 150 km')

        toast.locator('button').click()
        expect(page.locator('#garage')).to_be_visible()
        page.click('.car-opt[data-id="golf-r"]')
        expect(page.locator('.car-opt[data-id="golf-r"]')).to_have_attribute('aria-checked', 'true')
        # Every shell colour is free
        expect(page.locator('.clam-opt.locked')).to_have_count(0)
        page.click('.clam-opt[data-shell="#c23030"]')
        expect(page.locator('.clam-opt[data-shell="#c23030"]')).to_have_attribute('aria-checked', 'true')
        expect(page.locator('.car-opt[data-id="fiesta-st"]')).to_have_class('car-opt locked')
        expect(page.locator('#badge-list .badge.earned')).to_have_count(6)  # incl. Marathon (over 42.2 km)

        # Car extras: paint for this car, rims, tint, lip spoiler; badge-only extras stay locked, colours never
        page.locator('#paint-row .chip', has_text='Western purple').click()
        page.locator('.extra-row .chip', has_text='Bronze').click()
        page.locator('.extra-row .chip', has_text='Dark').click()
        page.locator('.extra-row .chip', has_text='Lip').click()
        expect(page.locator('.extra-row .chip', has_text='Big wing')).to_have_attribute('aria-disabled', 'true')
        expect(page.locator('.extra-row .chip', has_text='Limo')).to_have_attribute('aria-disabled', 'true')
        expect(page.locator('.extra-row .chip', has_text='Chrome')).not_to_have_attribute('aria-disabled', 'true')
        expect(page.locator('.extra-row .chip', has_text='Gold underglow')).not_to_have_attribute('aria-disabled', 'true')
        expect(page.locator('#plate-input')).to_have_count(0)
        page.locator('#horn-row .chip', has_text='Campus goose').click()
        expect(page.locator('#horn-row .chip', has_text='Campus goose')).to_have_attribute('aria-checked', 'true')
        look = page.evaluate("JSON.parse(localStorage.getItem('geloina:look'))")
        assert look['horn'] == 'goose', look
        assert look['car'] == 'golf-r' and look['paints']['golf-r'].lower() == '#4f2683', look
        assert look['extras'] == {'rims': '#a86a3a', 'tint': 'dark', 'spoiler': 'lip'}, look
        page.click('#garage-done')
        expect(page.locator('#end')).to_be_visible()

        # Share image: a 1080x1920 picture of the dive
        page.click('#btn-card')
        expect(page.locator('#card-dialog')).to_be_visible()
        size = page.evaluate("new Promise(r => { const i = document.querySelector('#card-img'); const f = () => r([i.naturalWidth, i.naturalHeight]); i.complete ? f() : i.onload = f; })")
        assert size == [1080, 1920], size
        assert page.get_attribute('#card-img', 'src').startswith('data:image/png')
        with page.expect_download() as dl:
            page.click('#card-download')
        assert dl.value.suggested_filename == 'geloina-result.png'
        page.click('#card-close')

        # Challenge a friend: the code carries the route; the friend plays the same prompts and compares
        page.click('#btn-challenge')
        expect(page.locator('#share-text')).to_contain_text('challenged you on Geloina: 7,000 m')
        message = page.inner_text('#share-text')
        assert 'Play: http://localhost:8765/index.html?c=' in message, message
        code = message.strip().split(' ')[-1]
        page.click('#btn-home')
        page.click('#btn-code')
        page.fill('#code-input', 'not a code')
        page.click('#code-play')
        expect(page.locator('#code-status')).to_contain_text("isn't a challenge code")
        page.fill('#code-input', f'Beat me! {code}')
        page.click('#code-play')
        for _ in range(7):
            expect(page.locator('#prompt-card')).to_be_visible(timeout=15000)
            expect(page.locator('#mode-label')).to_have_text('CHALLENGE')
            page.fill('#answer', an_answer(page, 'alex'))
            page.press('#answer', 'Enter')
            expect(page.locator('#reveal')).to_be_visible()
            page.click('#btn-next')
        expect(page.locator('#vs-box')).to_be_visible(timeout=15000)
        expect(page.locator('#vs-title')).to_contain_text('WINS')
        expect(page.locator('#vs-sub')).to_have_text('You 700 m, A friend 7,000 m')
        expect(page.locator('#vs-rows li')).to_have_count(8)
        expect(page.locator('#unl-box')).to_be_hidden()

        # A challenge link opens a card on the home screen
        page.goto(URL + '&c=' + code)
        expect(page.locator('#challenge-card')).to_be_visible(timeout=15000)
        expect(page.locator('#challenge-text')).to_contain_text('A friend drove 7,000 m')
        page.goto(URL)

        # Hint: shows a first letter, and the answer scores half
        page.click('#btn-home')
        page.click('#btn-unlimited')
        expect(page.locator('#prompt-card')).to_be_visible(timeout=15000)
        page.click('#btn-hint')
        expect(page.locator('#hint-text')).to_contain_text('Try one starting with')
        expect(page.locator('#btn-hint')).to_be_disabled()
        page.fill('#answer', an_answer(page, 'gelo'))
        page.press('#answer', 'Enter')
        expect(page.locator('#reveal-points')).to_have_text('50 pts (hint: half)')
        expect(page.locator('#reveal-meters')).to_have_text('500 m')
        page.click('#btn-next')
        expect(page.locator('#btn-hint')).to_be_enabled()
        expect(page.locator('#hint-text')).to_have_text('')

        # Hard mode: 15 seconds, and one wrong guess ends the prompt
        page.click('#btn-home')
        page.click('#btn-hard')
        expect(page.locator('#btn-hard')).to_have_attribute('aria-pressed', 'true')
        page.click('#btn-unlimited')
        expect(page.locator('#prompt-card')).to_be_visible(timeout=15000)
        expect(page.locator('#mode-label')).to_have_text('HARD')
        expect(page.locator('#btn-hint')).to_be_hidden()
        assert int(page.inner_text('#timer')) <= 15
        page.fill('#answer', 'qqqqqq')
        page.press('#answer', 'Enter')
        expect(page.locator('#reveal')).to_be_visible()
        expect(page.locator('#reveal-note')).to_contain_text('One guess only')

        assert not errors, errors
        browser.close()
        print('progress: OK')


if __name__ == '__main__':
    run()

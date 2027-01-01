import './styles/footer.css';

const PAGE_URL = 'https://facebook.com/igisaythingsinyellowtext';

/** Reminds people to credit the page, watermark or not (aky, 2027-01-01). */
export function CreditNote() {
  return (
    <p className="hint credit-note">
      Posting it? Always credit{' '}
      <a href={PAGE_URL} target="_blank" rel="noreferrer">
        i say things in yellow text
      </a>
      , even without the watermark.
    </p>
  );
}

/** Every link opens a new tab, so a caption in progress is never lost. */
export function Footer() {
  return (
    <footer className="footer">
      <nav className="footer-links" aria-label="About this site">
        <a href={PAGE_URL} target="_blank" rel="noreferrer">
          Facebook Page
        </a>
        <a href="./terms.html" target="_blank">
          Terms of Use
        </a>
        <a href="./privacy.html" target="_blank">
          Privacy Policy
        </a>
      </nav>
      <p className="footer-by">
        Built with{' '}
        <svg className="heart" viewBox="0 0 24 24" role="img" aria-label="heart">
          <path d="M12 21 3.6 12.7a5.4 5.4 0 0 1 7.6-7.6l.8.8.8-.8a5.4 5.4 0 0 1 7.6 7.6Z" />
        </svg>{' '}
        by akiakyo
      </p>
    </footer>
  );
}

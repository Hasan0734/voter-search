export default function Header({ onUploadClick }: { onUploadClick: () => void }) {
  return (
    <header className="topbar">
      <div className="container topbar-inner">
        <a className="logo" href="#top" aria-label="ভোটার খুঁজুন — হোম">
          <span className="logo-mark" aria-hidden="true">ভো</span>
          ভোটার খুঁজুন
        </a>
        <nav className="topnav" aria-label="প্রধান নেভিগেশন">
          <a href="#search">খুঁজুন</a>
          <a href="#lists">আমার তালিকা</a>
          <a href="#how">যেভাবে কাজ করে</a>
          <button type="button" className="btn small" onClick={onUploadClick}>
            PDF আপলোড
          </button>
        </nav>
      </div>
    </header>
  );
}

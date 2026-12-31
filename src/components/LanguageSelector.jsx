import React, { memo, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown, Globe, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../i18n.js';

const LanguageSelector = memo(function LanguageSelector() {
  const { i18n, t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);
  const searchRef = useRef(null);
  const triggerRef = useRef(null);

  const currentLang = useMemo(
    () => LANGUAGES.find((l) => l.code === i18n.language) || LANGUAGES[0],
    [i18n.language]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      (l) =>
        l.nativeName.toLowerCase().includes(q) ||
        l.englishName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('keydown', onEsc);
    const hasFinePointer =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: fine)').matches;
    const id = hasFinePointer
      ? window.setTimeout(() => searchRef.current?.focus(), 60)
      : null;
    return () => {
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('keydown', onEsc);
      if (id !== null) window.clearTimeout(id);
    };
  }, [open]);

  const handleSelect = (code) => {
    i18n.changeLanguage(code);
    setOpen(false);
    setQuery('');
    triggerRef.current?.focus();
  };

  return (
    <div className="lang-wrap" ref={wrapRef} onClick={(e) => e.stopPropagation()}>
      <button
        ref={triggerRef}
        type="button"
        className="ny-lang-btn"
        onClick={() => setOpen((p) => !p)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t('topbar.selectLanguage')}: ${currentLang.nativeName}`}
      >
        <Globe size={15} aria-hidden="true" />
        <span className="ny-lang-name">{currentLang.nativeName}</span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          style={{
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.2s ease',
          }}
        />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="ny-lang-popover"
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.18 }}
          >
            <div className="ny-lang-head">
              <div className="ny-lang-search-wrap">
                <Search size={14} className="ny-search-icon" aria-hidden="true" />
                <input
                  ref={searchRef}
                  type="search"
                  className="ny-lang-search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('topbar.searchLanguage')}
                  aria-label={t('topbar.searchLanguage')}
                />
                {query && (
                  <button
                    type="button"
                    className="ny-search-clear"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <div className="ny-lang-meta">
                <span>{t('topbar.languagesCount')}</span>
                <span>{currentLang.nativeName}</span>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="ny-lang-empty">{t('topbar.noResults')}</div>
            ) : (
              <ul className="ny-lang-list" role="listbox">
                {filtered.map((item) => {
                  const active = item.code === i18n.language;
                  return (
                    <li key={item.code} role="option" aria-selected={active}>
                      <button
                        type="button"
                        className={`ny-lang-option ${active ? 'selected' : ''}`}
                        onClick={() => handleSelect(item.code)}
                        dir={item.dir}
                        lang={item.code}
                      >
                        <span className="ny-lang-names">
                          <span className="ny-native">{item.nativeName}</span>
                          <span className="ny-english" dir="ltr">
                            {item.englishName}
                          </span>
                        </span>
                        <span className="ny-lang-right">
                          {item.dir === 'rtl' && <span className="ny-rtl-chip">RTL</span>}
                          {active && <Check size={15} />}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

export default LanguageSelector;

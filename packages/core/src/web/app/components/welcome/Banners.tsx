import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { Button } from 'antd';
import classNames from 'classnames';
import { sprintf } from 'sprintf-js';

import { useIsMobile } from '@core/app/stores/screenStore';
import useI18n from '@core/helpers/useI18n';
import browser from '@core/implementations/browser';

import styles from './Banners.module.scss';

export interface IBanner {
  image_desktop: string;
  image_mobile: string;
  url: string;
}

interface Props {
  banners: IBanner[];
}

// Long enough to read a banner and decide whether to click it
const loopInterval = 7000;
const transitionDuration = 500;

const Banners = ({ banners }: Props) => {
  const { welcome_page: t } = useI18n();
  const isMobile = useIsMobile();
  const scrollRef = useRef({ page: 1, scrolling: false });
  const bannersRef = useRef<HTMLDivElement | null>(null);
  const infiniteBanners = useMemo(() => [banners.at(-1)!, ...banners, banners[0]], [banners]);
  const autoLoopTimer = useRef<NodeJS.Timeout | null>(null);
  // Hovering or focusing the carousel holds the current banner, so it cannot slide away under the pointer
  const isPaused = useRef(false);
  const moveRef = useRef<(direction: -1 | 1) => void>(() => {});
  // Index in `infiniteBanners` of the slide on screen. The others are off to the sides: reachable by
  // Tab they would be focused without being seen, and the browser would scroll the strip to show them.
  const [visiblePage, setVisiblePage] = useState(1);
  const activeIndex = (visiblePage - 1 + banners.length) % banners.length;
  const canAutoLoop = useMemo(
    () => banners.length > 1 && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    [banners.length],
  );

  const stopAutoLoop = () => {
    if (autoLoopTimer.current) {
      clearTimeout(autoLoopTimer.current);
      autoLoopTimer.current = null;
    }
  };

  const startAutoLoop = useCallback(() => {
    stopAutoLoop();

    if (canAutoLoop && !isPaused.current) {
      autoLoopTimer.current = setTimeout(() => moveRef.current(1), loopInterval);
    }
  }, [canAutoLoop]);

  const move = useCallback(
    (direction: -1 | 1) => {
      const container = bannersRef.current;

      if (scrollRef.current.scrolling || !container) return;

      stopAutoLoop();
      scrollRef.current.scrolling = true;

      // On a cloned banner at either end: jump to its original without animation, then move on
      const jumpTo = (page: number) => {
        scrollRef.current.page = page;
        container.classList.add(styles['no-transition']);
        container.style.right = `${page * 100}%`;
        void container.offsetWidth; // Trigger reflow
        container.classList.remove(styles['no-transition']);
      };

      if (direction === 1 && scrollRef.current.page === infiniteBanners.length - 1) jumpTo(1);
      else if (direction === -1 && scrollRef.current.page === 0) jumpTo(infiniteBanners.length - 2);

      scrollRef.current.page += direction;
      container.style.right = `${scrollRef.current.page * 100}%`;
      setVisiblePage(scrollRef.current.page);

      setTimeout(() => {
        scrollRef.current.scrolling = false;
        startAutoLoop();
      }, transitionDuration);
    },
    [infiniteBanners.length, startAutoLoop],
  );

  moveRef.current = move;

  const handlePause = () => {
    isPaused.current = true;
    stopAutoLoop();
  };

  const handleResume = () => {
    isPaused.current = false;
    startAutoLoop();
  };

  useEffect(() => {
    startAutoLoop();

    return stopAutoLoop;
  }, [banners, startAutoLoop]);

  if (banners.length === 0) {
    return null;
  }

  return (
    <div
      aria-label={t.banner.label}
      aria-roledescription="carousel"
      className={styles.container}
      onBlur={handleResume}
      onFocus={handlePause}
      onMouseEnter={handlePause}
      onMouseLeave={handleResume}
      role="group"
    >
      <div className={styles.viewport}>
        <div className={styles.banners} ref={bannersRef}>
          {infiniteBanners.map((banner, index) => {
            const isOffScreen = index !== visiblePage;
            const bannerIndex = (index - 1 + banners.length) % banners.length;

            return (
              <div aria-hidden={isOffScreen || undefined} className={styles.banner} key={index}>
                <a
                  href={banner.url}
                  onClick={(e) => {
                    e.preventDefault();
                    browser.open(banner.url);
                  }}
                  tabIndex={isOffScreen ? -1 : undefined}
                >
                  <img
                    alt={sprintf(t.banner.alt, bannerIndex + 1, banners.length)}
                    draggable="false"
                    src={isMobile ? banner.image_mobile : banner.image_desktop}
                  />
                </a>
              </div>
            );
          })}
        </div>
      </div>
      {banners.length > 1 && (
        <div className={styles.controls}>
          <Button
            aria-label={t.banner.previous}
            className={styles.prev}
            icon={<LeftOutlined />}
            onClick={() => move(-1)}
            shape="circle"
          />
          <div aria-hidden className={styles.dots}>
            {banners.map((_, index) => (
              <span className={classNames(styles.dot, { [styles.active]: index === activeIndex })} key={index} />
            ))}
          </div>
          <Button
            aria-label={t.banner.next}
            className={styles.next}
            icon={<RightOutlined />}
            onClick={() => move(1)}
            shape="circle"
          />
        </div>
      )}
    </div>
  );
};

export default Banners;

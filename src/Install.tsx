import { useEffect, useState } from 'react'
import { Download, RefreshCw, WifiOff, CheckCircle2 } from 'lucide-react'
import { Modal } from './ui'

type InstallPrompt = Event & { prompt: () => Promise<unknown> }

export function Install() {
  const [dialog, open] = useState(false)
  const [prompt, offer] = useState<InstallPrompt>()
  const [installed, mark] = useState(
    () =>
      matchMedia('(display-mode: standalone)').matches ||
      !!(navigator as Navigator & { standalone?: boolean }).standalone,
  )
  const [ready, setReady] = useState<'loading' | 'offline' | 'failed'>('loading')
  const [waiting, update] = useState<ServiceWorker>()

  useEffect(() => {
    function capture(e: Event) {
      e.preventDefault()
      offer(e as InstallPrompt)
    }
    function done() {
      mark(true)
      open(false)
    }
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', done)
    const sw = navigator.serviceWorker
    if (!sw) setReady('failed')
    else {
      sw.register('./sw.js', { scope: './', updateViaCache: 'none' })
        .then((reg) => {
          function check() {
            if (reg.waiting && sw.controller) update(reg.waiting)
            const next = reg.installing
            if (next)
              next.onstatechange = () => {
                if (next.state === 'installed' && sw.controller) update(next)
                if (next.state === 'redundant' && !reg.active) setReady('failed')
              }
          }
          check()
          reg.onupdatefound = check
          sw.ready.then(() => setReady('offline'))
        })
        .catch(() => setReady('failed'))
    }
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', done)
    }
  }, [])
  if (installed && !waiting && ready !== 'failed') return null
  const label = waiting ? 'Обновить приложение' : installed ? 'Офлайн-режим' : 'Установить приложение'
  return (
    <>
      <button className="icon installIcon" title={label} aria-label={label} onClick={() => open(true)}>
        {waiting ? <RefreshCw size={19} /> : installed ? <WifiOff size={19} /> : <Download size={20} />}
      </button>
      {dialog && (
        <Modal title={label} close={() => open(false)}>
          {waiting ? (
            <>
              <p>
                Новая версия загружена. Обновите страницу сейчас или закройте все окна приложения.
                Сохранённые настройки и отпуска останутся на этом устройстве.
              </p>
              <button
                className="primary wide"
                onClick={() => {
                  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), {
                    once: true,
                  })
                  waiting.postMessage('apply-update')
                }}
              >
                Обновить сейчас
              </button>
            </>
          ) : (
            <>
              <p className="note">
                {ready === 'offline' ? (
                  <>
                    <CheckCircle2 size={20} />
                    Календарь готов к работе без интернета.
                  </>
                ) : ready === 'loading' ? (
                  'Загружаем файлы для работы без интернета…'
                ) : (
                  'Не удалось сохранить приложение для работы без сети. Обновите страницу при стабильном подключении.'
                )}
              </p>
              {!installed && (
                <>
                  <p>Откройте «Оклад» в отдельном окне с главного экрана или из меню приложений.</p>
                  {prompt ? (
                    <button
                      className="primary wide"
                      onClick={async () => {
                        offer(undefined)
                        await prompt.prompt()
                      }}
                    >
                      <Download size={18} />
                      Установить «Оклад»
                    </button>
                  ) : (
                    <>
                      <p>
                        <b>Chrome и Edge</b> · Выберите «Установить приложение» в меню браузера или
                        нажмите значок установки в адресной строке.
                      </p>
                      <p>
                        <b>iPhone и iPad</b> · В Safari нажмите «Поделиться» → «На экран Домой».
                      </p>
                      <p>
                        <b>Safari на Mac</b> · В macOS Sonoma и новее выберите «Файл» → «Добавить в
                        Dock».
                      </p>
                    </>
                  )}
                  <p>
                    Данные хранятся в текущем профиле. Установленная версия на устройствах Apple может
                    иметь отдельные настройки.
                  </p>
                </>
              )}
            </>
          )}
        </Modal>
      )}
    </>
  )
}

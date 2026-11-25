import { GithubIcon } from 'lucide-react'

import { store, useShallowState } from '@/store'
import type { PropsWithChildren } from 'react'
import config from '../../../config'
import { cn } from '../../../utils/tw'
import { Hotkeys } from '../../common/hotkeys'
import { Modal } from '../../common/modal'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '../../ui/accordion'
import { Button } from '../../ui/button'
import { ScrollArea } from '../../ui/scroll-area'

const Link = ({ children, href }: PropsWithChildren<{ href: string }>) => (
  <a
    href={href}
    target='_blank'
    rel='noreferrer noopener noreferer'
    className='font-bold hover:text-primary focus-visible:outline-2'
  >
    {children}
  </a>
)

const ToggleVoroforceDevMode = () => {
  const { voroforceDevSceneEnabled, setVoroforceDevSceneEnabled } = store()

  return (
    <Button
      onClick={() => setVoroforceDevSceneEnabled(!voroforceDevSceneEnabled)}
      size='sm'
      className='mx-1 cursor-pointer'
    >
      Показать или скрыть
    </Button>
  )
}

const items = [
  {
    title: 'Источники и права',
    content: (
      <>
        <p>
          <b>Это некоммерческий проект.</b> Материалы используются в информационных
          и образовательных целях. Права на них принадлежат правообладателям.
          По вопросам использования материалов можно{' '}
          <Link href={`mailto:${config.contactEmail}`}>связаться с автором</Link>.
        </p>
        <br />
        <p>
          Данные фильмов доступны по лицензии{' '}
          <Link href='http://opendatacommons.org/licenses/by/1.0/'>
            Open Data Commons Attribution License
          </Link>{' '}
          и взяты из набора{' '}
          <Link href='https://www.kaggle.com/datasets/asaniczka/tmdb-movies-dataset-2023-930k-movies/data'>
            Kaggle's TMDB Movies Dataset
          </Link>
        </p>
        <br />
        <p>
          Данные сериалов предоставлены <Link href='https://www.tvmaze.com/'>TVmaze</Link> по лицензии{' '}
          <Link href='https://creativecommons.org/licenses/by-sa/4.0/'>CC BY-SA</Link>. Данные аниме получены из{' '}
          <Link href='https://github.com/manami-project/anime-offline-database'>Anime Offline Database</Link> по лицензиям{' '}
          <Link href='https://opendatacommons.org/licenses/odbl/1-0/'>ODbL</Link> и{' '}
          <Link href='https://opendatacommons.org/licenses/dbcl/1-0/'>DbCL</Link>. Русские названия и описания аниме: <Link href='https://shikimori.one/'>Shikimori</Link>.
          Русские названия: <Link href='https://www.wikidata.org/'>Wikidata</Link>. Описания из Википедии доступны по лицензии{' '}
          <Link href='https://creativecommons.org/licenses/by-sa/4.0/'>CC BY-SA</Link>, авторы указаны в истории соответствующей статьи.
        </p>
        <br />
        <p>
          В шейдерах использованы и адаптированы работы авторов{' '}
          <Link href='https://shadertoy.com'>Shadertoy</Link>.
          Некоторые алгоритмы сами основаны на других работах.
        </p>
      </>
    ),
  },
  {
    title: 'О проекте',
    content: (
      <>
        <p>
          В Улье можно исследовать кино по интерактивной карте постеров.
        </p>
        <br />
        <p>
          Исходная карта использует снимок популярных фильмов{' '}
          <Link href={config.tmdbUrl}>TMDB</Link> на начало 2025 года.
          Порядок идёт от центра к краям по убыванию популярности.
        </p>
        <p>
          <Link href='https://www.themoviedb.org/'>
            <img
              alt='TMDB'
              width={82}
              src='https://www.themoviedb.org/assets/v4/logos/v2/blue_short-8e7b30f73a4020692ccca9c88bafe5dcb6f8a62a4c6bc55cd9ba82bb2cd95f6c.svg'
            />
          </Link>
          This product uses the TMDB API but is not endorsed or certified by TMDB.
        </p>
        <br />
        <p>
          <small>
            <i>Популярность и зрительская оценка — разные показатели.</i>
          </small>
        </p>
      </>
    ),
  },
  {
    title: 'Управление',
    content: <Hotkeys />,
    className: 'hidden mouse:block',
  },
  {
    title: 'Как устроен Улей',
    content: (
      <>
        <p>
          Постеры образуют диаграмму Вороного. Положение центров ячеек рассчитывает
          силовая симуляция с ограничениями сетки. Расчёты выполняются в Web Workers,
          а WebGL2 рисует результат.
        </p>
        <br />
        <Button variant='default' asChild>
          <a
            href={config.sourceCodeUrl}
            target='_blank'
            rel='noreferrer noopener noreferer'
          >
            <GithubIcon /> Исходный код
          </a>
        </Button>
      </>
    ),
  },
  {
    title: 'Диаграмма Вороного',
    content: (
      <>
        <p>
          <Link href='https://en.wikipedia.org/wiki/Voronoi_diagram'>
            Диаграммы Вороного
          </Link>{' '}
          встречаются и в{' '}
          <Link href='https://www.google.com/search?q=examples+of+voronoi+patterns+in+nature'>
            природе
          </Link>{' '}
          и в архитектуре. Здесь они помогают собрать постеры в интерактивное поле.
        </p>
        <br />
        <p>
          Центры привязаны к сетке, поэтому размеры ячеек близки. При вычислении
          расстояния вертикальная составляющая увеличивается в 1,5 раза.
          В отдельных режимах применяются веса ячеек и искажения.
        </p>
        <br />
        <p className='hidden md:inline-block'>
          <ToggleVoroforceDevMode /> центры ячеек. При сильных искажениях центры
          могут визуально расходиться с итоговой геометрией.
        </p>
      </>
    ),
  },
  {
    title: 'Силовая раскладка',
    content: (
      <>
        <p>
          Силовая симуляция выполняется на процессоре в Web Worker.
          В её основе подход{' '}
          <Link href='https://github.com/d3/d3-force'>D3-force</Link> с интегрированием Верле.
        </p>
        <br />
        <p>
          Расчёт на видеокарте можно было бы реализовать средствами WebGL или WebGPU.
        </p>
        <br />
        <p>
          Другой способ ускорения — рассчитывать часть ячеек и интерполировать остальные.
        </p>
      </>
    ),
  },
  {
    title: 'Шейдеры',
    content: (
      <>
        <p>
          Алгоритмы шейдеров опираются на работы авторов{' '}
          <Link href='https://shadertoy.com'>Shadertoy</Link>.
        </p>
        <br />
        <p>
          За один проход шейдер сравнивает расстояния до ближайших соседей по
          сетке и до соседей в небольшом радиусе. Ограничение скорости движения
          ячеек сглаживает задержку обновления.
        </p>
      </>
    ),
  },
  {
    title: 'Как загружаются постеры',
    content: (
      <>
        <p>
          Постеры собраны в сжатые текстурные атласы. Они загружаются по мере
          необходимости на нескольких уровнях качества. На самом низком уровне
          размер одного постера составляет 4×6 пикселей.
        </p>
        <br />
        <p className='pb-6'>
          Другой пример визуализации больших наборов изображений — проект{' '}
          <Link href='https://github.com/pleonard212/pix-plot'>pix-plot</Link>.
        </p>
      </>
    ),
  },
]

export const About = () => {
  const { open, setOpen } = useShallowState((state) => ({
    open: state.aboutOpen,
    setOpen: state.setAboutOpen,
  }))

  return (
    <Modal
      rootProps={{
        open: open,
        onClose: () => setOpen(false),
      }}
      overlay
      header={
        <div className='flex h-18 w-full bg-gradient-to-t from-0% from-transparent via-60% via-background to-100% to-background max-md:hidden' />
      }
      footer={
        <div className='flex w-full flex-row justify-between gap-3 bg-gradient-to-b from-0% from-transparent via-60% via-background to-100% to-background p-6 pt-24 md:gap-6'>
          <Button variant='outline' onClick={() => setOpen(false)}>
            Закрыть
          </Button>
        </div>
      }
    >
      <ScrollArea
        className='not-landscape:w-full not-landscape:rounded-t-3xl bg-background/60 lg:w-full lg:rounded-3xl landscape:h-full landscape:rounded-l-3xl'
        innerClassName='max-h-[calc(100vh-var(--spacing)*6*2)]'
      >
        <Accordion
          type='multiple'
          className='w-full p-6 pb-18 md:pr-10 lg:pt-12 lg:pb-24'
          defaultValue={['1', '2', '3']}
        >
          {items.map(({ title, content, className }, index) => (
            <AccordionItem
              key={title}
              value={`${index}`}
              className={cn('w-full cursor-auto', className)}
            >
              <AccordionTrigger className='w-full cursor-pointer font-bold text-lg uppercase leading-none underline-offset-3 [&>svg]:size-6'>
                {title}
              </AccordionTrigger>
              <AccordionContent className='text-base'>
                {content}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </ScrollArea>
    </Modal>
  )
}

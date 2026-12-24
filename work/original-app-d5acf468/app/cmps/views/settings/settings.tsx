import { useShallowState } from '@/store'
import { Modal } from '../../common/modal'
import { SmallScreenWarning } from '../../common/small-screen-warning'
import { Button } from '../../ui/button'
import { ScrollArea } from '../../ui/scroll-area'
import { DisplaySettings } from '../../workspace/workspace-settings'

export const Settings = () => {
  const { open, setOpen } = useShallowState(state => ({
    open: state.settingsOpen,
    setOpen: state.setSettingsOpen,
  }))

  return (
    <Modal
      rootProps={{ open, onClose: () => setOpen(false) }}
      overlay
      innerContentProps={{ className: 'hive-settings-panel' }}
      footer={
        <div className='p-4 md:p-6'>
          <Button variant='outline' onClick={() => setOpen(false)}>Закрыть</Button>
        </div>
      }
    >
      <ScrollArea
        className='not-landscape:w-full bg-background/60 lg:w-full landscape:h-full'
        innerClassName='max-h-[calc(100vh-var(--spacing)*12)]'
      >
        <div className='grid gap-4 px-4 pb-18 md:px-6 md:pb-24'>
          <SmallScreenWarning />
          <DisplaySettings initialTab='hive' />
        </div>
      </ScrollArea>
    </Modal>
  )
}

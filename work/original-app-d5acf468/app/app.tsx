import { Navbar, ThemeProvider } from './cmps/layout'
import PrimaryViews from './cmps/views'
import { Intro } from './cmps/views/intro'
import { Workspace } from './cmps/workspace/workspace'

const App = () => (
  <ThemeProvider>
    <Navbar />
    <PrimaryViews />
    <Intro />
    <Workspace />
  </ThemeProvider>
)

export default App

import {expect,it} from 'vitest'
import {choosePlot,cleanPlot} from './catalog-plot'
it('rejects Wikipedia-style production leads and prefers actual Russian plots',()=>{
 expect(cleanPlot('«Фильм» — польский фильм 2011 года, снятый режиссёром Яном Комасой. Международная премьера состоялась в феврале.')).toBe('')
 expect(cleanPlot('The Movie is a 2005 British short film directed by Chris Cunningham.')).toBe('')
 expect(choosePlot('A young man enters a strange world.','Герой попадает в незнакомый мир и пытается найти дорогу домой.')).toBe('Герой попадает в незнакомый мир и пытается найти дорогу домой.')
 expect(choosePlot('«Фильм» — фильм режиссёра Иванова.','A detective investigates a mysterious disappearance.')).toBe('A detective investigates a mysterious disappearance.')
 expect(cleanPlot('Девушка мечтает стать режиссёром и отправляется в большой город.')).toContain('мечтает')
})

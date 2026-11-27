import { expect,it } from 'vitest'
import { restoreRecognizedMovies, recognizedMovieKind } from './catalog-recognition'
import type { CatalogFilm } from './local-catalog'
it('restores missing localized hit and enriches existing movie without changing library ID or mixing TV identity',()=>{
  const films:CatalogFilm[]=[{id:-123,tmdb_id:155,tmdb_type:'movie',title:'Тёмный рыцарь',cast:'',release_year:2008,imdb_id:'tt0468569'},{id:496243,tmdb_type:'tv',title:'Сериал',cast:''}]
  const metadata=[
    {id:155,title:'The Dark Knight',imdb_id:'tt0468569',release_year:2008,vote_count:30619,vote_average:8.5,popularity:130,poster_path:'/abc.jpg'},
    {id:496243,title:'Parasite',imdb_id:'tt6751668',release_year:2019,vote_count:16430,vote_average:8.5,popularity:70,poster_path:'/abc.jpg'},
    {id:458156,title:'John Wick 3',imdb_id:'tt6146586',release_year:2019,vote_count:9711,vote_average:7.4,popularity:40,poster_path:'/abc.jpg'},
    {id:555,title:'Unknown',imdb_id:'tt1234567',release_year:2020,vote_count:3,vote_average:10,poster_path:'/abc.jpg'},
  ]
  const labels={'496243':{title:'Паразиты'},'458156':{title:'Джон Уик 3'},'555':{title:'Неизвестный'}}
  expect(restoreRecognizedMovies(films,metadata,labels,{})).toEqual({added:1,enriched:1})
  expect(films[0].id).toBe(-123)
  expect(films[0].vote_count).toBe(30619)
  expect(films[1].title).toBe('Сериал')
  expect(films[2].title).toBe('Джон Уик 3')
  expect(restoreRecognizedMovies(films,metadata,labels,{})).toEqual({added:0,enriched:0})
})


it('does not classify western animated co-productions as anime just because Japan participates',()=>{
  expect(recognizedMovieKind({id:502356,genres:'Animation, Family',production_countries:'Japan, United States of America'})).toBe('cartoon')
  expect(recognizedMovieKind({id:1,genres:'Animation',production_countries:'Japan, United States of America',original_language:'en'})).toBe('cartoon')
  expect(recognizedMovieKind({id:2,genres:'Animation',production_countries:'Japan'})).toBe('anime')
  expect(recognizedMovieKind({id:3,genres:'Animation',production_countries:'Japan, France',original_language:'ja'})).toBe('anime')
  expect(recognizedMovieKind({id:4,genres:'Animation',production_countries:'Japan, United States of America'})).toBe('cartoon')
})

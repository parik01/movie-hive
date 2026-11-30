// Editorial animation collections. Match complete titles and premiere years, not loose keywords.
// Reference: cartoonnetwork.com/legal/ratings.html; disneyplus.com/explore/articles/saturday-morning-cartoons;
// disneyanimation.com/films/; pixar.com/feature-films/; dreamworks.com/movies;
// sonypicturesanimation.com/projects/films; illumination.com; aardman.com/film-tv-games; souzmult.ru/multcatalogcollection.
import type { CatalogSummary } from './local-catalog'
export const cartoonGenreLabels: Record<string,string> = {
  'cg-childhood':'Мультфильмы детства', 'cg-family':'Семейные', 'cg-kids':'Детские', 'cg-adventure':'Приключения', 'cg-comedy':'Юмор и комедия',
  'cg-fantasy':'Сказки и магия', 'cg-superhero':'Супергерои', 'cg-scifi':'Фантастика и роботы',
  'cg-action':'Экшен', 'cg-musical':'Музыкальные', 'cg-mystery':'Тайны и детективы',
  'cg-spooky':'Мистика и страшилки', 'cg-drama':'Трогательные истории', 'cg-learning':'Познавательные',
  'cg-sports':'Спорт', 'cg-romance':'Романтика', 'cg-animals':'Животные', 'cg-princess':'Принцессы и волшебство', 'cg-friendship':'Дружба и взросление', 'cg-preschool':'Для малышей', 'cg-tech':'Роботы и техника'
}
export const cartoonChannelLabels:Record<string,string> = {
  cn:'Cartoon Network', nick:'Nickelodeon', disneytv:'Disney / Disney XD', jetix:'Jetix / Fox Kids', boomerang:'Boomerang', pbs:'PBS Kids', kidswb:"Kids’ WB", russtv:'Российское детское ТВ'
}
export const cartoonStudioLabels:Record<string,string> = {
  pixar:'Pixar', disney:'Walt Disney Animation', dreamworks:'DreamWorks', bluesky:'Blue Sky', illumination:'Illumination',
  sony:'Sony Pictures Animation', warner:'Warner Bros. Animation', hanna:'Hanna-Barbera', aardman:'Aardman', laika:'LAIKA',
  soyuz:'Союзмультфильм', melnitsa:'Мельница', peterburg:'Петербург'
}
const rawGenres: Record<string,string[]> = {
  'cg-family':['Family'], 'cg-kids':['Kids','Children'], 'cg-adventure':['Adventure','Action & Adventure'],
  'cg-comedy':['Comedy'], 'cg-fantasy':['Fantasy','Sci-Fi & Fantasy'], 'cg-scifi':['Science Fiction','Science-Fiction','Sci-Fi & Fantasy'],
  'cg-action':['Action','Action & Adventure'], 'cg-musical':['Music','Musical'], 'cg-mystery':['Mystery','Crime'],
  'cg-spooky':['Horror','Supernatural','Thriller'], 'cg-drama':['Drama'], 'cg-learning':['Education','Educational','Documentary'],
  'cg-sports':['Sports'], 'cg-romance':['Romance']
}
type Group = { key:string; type:'channel'|'studio'|'classic'|'genre'; entries:string }
const groups:Group[] = [
{key:'cn',type:'channel',entries:`1996|Dexter's Laboratory
1997|Johnny Bravo
1997|Cow and Chicken
1999|I Am Weasel
1998|The Powerpuff Girls
1999|Ed, Edd n Eddy
1999|Courage the Cowardly Dog
2000|Sheep in the Big City
2001|Samurai Jack
2001|Time Squad
2002|Codename: Kids Next Door
2003|The Grim Adventures of Billy & Mandy
2003|Duck Dodgers
2003|Teen Titans
2004|Foster's Home for Imaginary Friends
2004|Megas XLR
2005|Camp Lazlo
2005|My Gym Partner's a Monkey
2005|Ben 10
2007|Chowder
2008|The Marvelous Misadventures of Flapjack
2008|Ben 10: Alien Force
2010|Ben 10: Ultimate Alien
2010|Adventure Time
2010|Regular Show
2010|Generator Rex
2011|The Amazing World of Gumball
2012|Ben 10: Omniverse
2013|Steven Universe
2013|Teen Titans Go!
2014|Clarence
2014|Over the Garden Wall
2015|We Bare Bears
2016|The Powerpuff Girls
2016|Ben 10
2017|OK K.O.! Let's Be Heroes
2018|Craig of the Creek
2019|Infinity Train
2019|Mao Mao: Heroes of Pure Heart
2001|Justice League
2004|Justice League Unlimited
2007|Ben 10: Secret of the Omnitrix
2012|Ben 10: Destroy All Aliens
2020|Ben 10 vs. the Universe: The Movie`},
{key:'nick',type:'channel',entries:`1991|Rugrats
1991|Doug
1991|The Ren & Stimpy Show
1993|Rocko's Modern Life
1994|Aaahh!!! Real Monsters
1996|Hey Arnold!
1997|The Angry Beavers
1998|CatDog
1998|The Wild Thornberrys
1999|SpongeBob SquarePants
1999|Rocket Power
2000|As Told by Ginger
2001|The Fairly OddParents
2002|The Adventures of Jimmy Neutron: Boy Genius
2002|ChalkZone
2003|All Grown Up!
2004|Danny Phantom
2003|My Life as a Teenage Robot
2005|Avatar: The Last Airbender
2005|Catscratch
2005|The X's
2007|El Tigre: The Adventures of Manny Rivera
2007|Back at the Barnyard
2008|The Mighty B!
2008|The Penguins of Madagascar
2009|The Penguins of Madagascar
2010|T.U.F.F. Puppy
2010|Planet Sheen
2011|Kung Fu Panda: Legends of Awesomeness
2012|The Legend of Korra
2012|Teenage Mutant Ninja Turtles
2016|The Loud House
2019|The Casagrandes
2021|Rugrats`},
{key:'disneytv',type:'channel',entries:`1985|Adventures of the Gummi Bears
1987|DuckTales
1989|Chip 'n Dale Rescue Rangers
1990|TaleSpin
1991|Darkwing Duck
1992|Goof Troop
1992|The Little Mermaid
1993|Bonkers
1994|Gargoyles
1994|Aladdin
1995|Timon & Pumbaa
1996|Quack Pack
1996|The Mighty Ducks
1997|Recess
1997|101 Dalmatians: The Series
1998|Hercules
1999|The Weekenders
1988|The New Adventures of Winnie the Pooh
2000|Buzz Lightyear of Star Command
2001|The Legend of Tarzan
2001|House of Mouse
2002|Kim Possible
2003|Lilo & Stitch: The Series
2004|Dave the Barbarian
2004|Brandy & Mr. Whiskers
2005|American Dragon: Jake Long
2006|The Emperor's New School
2007|Phineas and Ferb
2006|The Replacements
2010|Fish Hooks
2010|Kick Buttowski: Suburban Daredevil
2012|Gravity Falls
2012|TRON: Uprising
2013|Wander Over Yonder
2014|The 7D
2015|Star vs. the Forces of Evil
2015|Penn Zero: Part-Time Hero
2017|DuckTales
2017|Tangled: The Series
2017|Rapunzel's Tangled Adventure
2019|Amphibia
2020|The Owl House
2018|Big City Greens
2022|Hamster & Gretel`},
{key:'jetix',type:'channel',entries:`1992|X-Men
1994|Spider-Man
1995|Bureau of Alien Detectors
1994|Life with Louie
1995|Life with Louie
1994|The Tick
1996|The Incredible Hulk
1997|The Adventures of Sam & Max: Freelance Police
1997|Extreme Ghostbusters
1998|The Secret Files of the Spy Dogs
1999|The Kids from Room 402
2000|The Kids from Room 402
2000|What's with Andy?
2001|What's with Andy?
2001|Totally Spies!
2001|The Mummy: The Animated Series
2003|Martin Mystery
2004|W.I.T.C.H.
2004|Super Robot Monkey Team Hyperforce Go!
2005|A.T.O.M.
2005|Get Ed
2006|Yin Yang Yo!
2006|Pucca
2006|Oban Star-Racers
2006|Team Galaxy
2006|Galactik Football
2007|The Amazing Adrenalini Brothers
2008|The Secret Show
2008|Monster Buster Club`},
{key:'boomerang',type:'channel',entries:`1940|Tom and Jerry
1958|The Huckleberry Hound Show
1960|The Flintstones
1961|Top Cat
1962|The Jetsons
1969|Scooby-Doo, Where Are You!
1972|The New Scooby-Doo Movies
1976|The Scooby-Doo Show
1988|A Pup Named Scooby-Doo
1993|The Pink Panther
2002|What's New, Scooby-Doo?
2006|Tom and Jerry Tales
2010|Scooby-Doo! Mystery Incorporated
2011|The Looney Tunes Show
2014|The Tom and Jerry Show
2015|Be Cool, Scooby-Doo!
2019|Scooby-Doo and Guess Who?`},
{key:'pbs',type:'channel',entries:`1996|Arthur
1994|The Magic School Bus
1999|Dragon Tales
2000|Clifford the Big Red Dog
2003|Cyberchase
2002|Cyberchase
2007|WordGirl
2008|Martha Speaks
2009|Dinosaur Train
2011|Wild Kratts
2012|Daniel Tiger's Neighborhood
2015|Nature Cat`},
{key:'kidswb',type:'channel',entries:`1995|Animaniacs
1993|Animaniacs
1995|Pinky and the Brain
1996|Superman: The Animated Series
1997|The New Batman Adventures
1999|Batman Beyond
2000|X-Men: Evolution
2000|Jackie Chan Adventures
2002|What's New, Scooby-Doo?
2003|Teen Titans
2004|The Batman
2005|Loonatics Unleashed
2008|The Spectacular Spider-Man`},
{key:'pixar',type:'studio',entries:`1995|Toy Story
1998|A Bug's Life
1999|Toy Story 2
2001|Monsters, Inc.
2003|Finding Nemo
2004|The Incredibles
2006|Cars
2007|Ratatouille
2008|WALL-E
2009|Up
2010|Toy Story 3
2011|Cars 2
2012|Brave
2013|Monsters University
2015|Inside Out
2015|The Good Dinosaur
2016|Finding Dory
2017|Cars 3
2017|Coco
2018|Incredibles 2
2019|Toy Story 4
2020|Onward
2020|Soul
2021|Luca
2022|Turning Red
2022|Lightyear
2023|Elemental
2024|Inside Out 2
2025|Elio
2026|Hoppers
2026|Toy Story 5
2021|Dug Days
2022|Cars on the Road
2024|Dream Productions
2025|Win or Lose`},
{key:'disney',type:'studio',entries:`1937|Snow White and the Seven Dwarfs
1940|Pinocchio
1940|Fantasia
1941|Dumbo
1942|Bambi
1950|Cinderella
1951|Alice in Wonderland
1953|Peter Pan
1955|Lady and the Tramp
1959|Sleeping Beauty
1961|One Hundred and One Dalmatians
1961|101 Dalmatians
1963|The Sword in the Stone
1967|The Jungle Book
1970|The Aristocats
1973|Robin Hood
1977|The Many Adventures of Winnie the Pooh
1977|The Rescuers
1981|The Fox and the Hound
1985|The Black Cauldron
1986|The Great Mouse Detective
1988|Oliver & Company
1989|The Little Mermaid
1990|The Rescuers Down Under
1991|Beauty and the Beast
1992|Aladdin
1994|The Lion King
1995|Pocahontas
1996|The Hunchback of Notre Dame
1997|Hercules
1998|Mulan
1999|Tarzan
1999|Fantasia 2000
2000|Dinosaur
2000|The Emperor's New Groove
2001|Atlantis: The Lost Empire
2002|Lilo & Stitch
2002|Treasure Planet
2003|Brother Bear
2004|Home on the Range
2005|Chicken Little
2007|Meet the Robinsons
2008|Bolt
2009|The Princess and the Frog
2010|Tangled
2011|Winnie the Pooh
2012|Wreck-It Ralph
2013|Frozen
2014|Big Hero 6
2016|Zootopia
2016|Moana
2018|Ralph Breaks the Internet
2019|Frozen II
2021|Raya and the Last Dragon
2021|Encanto
2022|Strange World
2023|Wish
2024|Moana 2
2025|Zootopia 2`},
{key:'dreamworks',type:'studio',entries:`1998|Antz
1998|The Prince of Egypt
2000|The Road to El Dorado
2000|Chicken Run
2002|Spirit: Stallion of the Cimarron
2003|Sinbad: Legend of the Seven Seas
2001|Shrek
2004|Shrek 2
2004|Shark Tale
2005|Madagascar
2005|Wallace & Gromit: The Curse of the Were-Rabbit
2006|Over the Hedge
2006|Flushed Away
2007|Shrek the Third
2007|Bee Movie
2008|Kung Fu Panda
2008|Madagascar: Escape 2 Africa
2009|Monsters vs. Aliens
2010|How to Train Your Dragon
2010|Shrek Forever After
2010|Megamind
2011|Kung Fu Panda 2
2011|Puss in Boots
2012|Madagascar 3: Europe's Most Wanted
2012|Rise of the Guardians
2013|The Croods
2013|Turbo
2014|Mr. Peabody & Sherman
2014|How to Train Your Dragon 2
2014|Penguins of Madagascar
2015|Home
2016|Kung Fu Panda 3
2016|Trolls
2017|The Boss Baby
2017|Captain Underpants: The First Epic Movie
2019|How to Train Your Dragon: The Hidden World
2019|Abominable
2020|Trolls World Tour
2020|The Croods: A New Age
2021|Spirit Untamed
2021|The Boss Baby: Family Business
2022|The Bad Guys
2022|Puss in Boots: The Last Wish
2023|Ruby Gillman, Teenage Kraken
2023|Trolls Band Together
2024|Kung Fu Panda 4
2024|The Wild Robot
2024|Orion and the Dark
2025|Dog Man
2025|The Bad Guys 2
2012|Dragons: Riders of Berk
2015|Dragons: Race to the Edge
2016|Trollhunters: Tales of Arcadia
2018|3Below: Tales of Arcadia
2020|Wizards: Tales of Arcadia
2008|The Penguins of Madagascar
2011|Kung Fu Panda: Legends of Awesomeness`},
{key:'bluesky',type:'studio',entries:`2002|Ice Age
2005|Robots
2006|Ice Age: The Meltdown
2008|Horton Hears a Who!
2009|Ice Age: Dawn of the Dinosaurs
2011|Rio
2012|Ice Age: Continental Drift
2013|Epic
2014|Rio 2
2015|The Peanuts Movie
2016|Ice Age: Collision Course
2017|Ferdinand
2019|Spies in Disguise`},
{key:'illumination',type:'studio',entries:`2010|Despicable Me
2011|Hop
2012|The Lorax
2013|Despicable Me 2
2015|Minions
2016|The Secret Life of Pets
2016|Sing
2017|Despicable Me 3
2018|The Grinch
2019|The Secret Life of Pets 2
2021|Sing 2
2022|Minions: The Rise of Gru
2023|The Super Mario Bros. Movie
2023|Migration
2024|Despicable Me 4
2026|The Super Mario Galaxy Movie
2026|Minions 3`},
{key:'sony',type:'studio',entries:`2006|Open Season
2007|Surf's Up
2008|Open Season 2
2009|Cloudy with a Chance of Meatballs
2010|Open Season 3
2011|The Smurfs
2011|Arthur Christmas
2012|Hotel Transylvania
2013|The Smurfs 2
2013|Cloudy with a Chance of Meatballs 2
2015|Hotel Transylvania 2
2015|Open Season: Scared Silly
2017|Surf's Up 2: WaveMania
2017|Smurfs: The Lost Village
2017|The Emoji Movie
2017|The Star
2018|Hotel Transylvania 3: Summer Vacation
2018|Spider-Man: Into the Spider-Verse
2021|The Mitchells vs. the Machines
2021|Wish Dragon
2021|Vivo
2022|Hotel Transylvania: Transformania
2023|Spider-Man: Across the Spider-Verse
2025|KPop Demon Hunters`},
{key:'warner',type:'studio',entries:`1992|Batman: The Animated Series
1993|Batman: Mask of the Phantasm
1996|Space Jam
1997|The New Batman Adventures
1996|Superman: The Animated Series
1998|Scooby-Doo on Zombie Island
1999|Batman Beyond
1999|The Iron Giant
2000|Batman Beyond: Return of the Joker
2001|Justice League
2003|Teen Titans
2004|Justice League Unlimited
2002|What's New, Scooby-Doo?
2004|The Batman
2006|Tom and Jerry Tales
2010|Scooby-Doo! Mystery Incorporated
2010|Young Justice
2011|The Looney Tunes Show
2013|Teen Titans Go!
2014|The Lego Movie
2016|Storks
2017|The Lego Batman Movie
2017|The Lego Ninjago Movie
2018|Smallfoot
2019|The Lego Movie 2: The Second Part
2020|Scoob!
2022|DC League of Super-Pets
2024|The Day the Earth Blew Up: A Looney Tunes Movie`},
{key:'hanna',type:'studio',entries:`1958|The Huckleberry Hound Show
1960|The Flintstones
1961|Top Cat
1962|The Jetsons
1964|Jonny Quest
1969|Scooby-Doo, Where Are You!
1972|The New Scooby-Doo Movies
1976|The Scooby-Doo Show
1988|A Pup Named Scooby-Doo
1981|The Smurfs
1996|Dexter's Laboratory
1997|Johnny Bravo
1997|Cow and Chicken
1998|The Powerpuff Girls
1999|Courage the Cowardly Dog`},
{key:'aardman',type:'studio',entries:`1989|A Grand Day Out
1993|The Wrong Trousers
1995|A Close Shave
2000|Chicken Run
2005|Wallace & Gromit: The Curse of the Were-Rabbit
2006|Flushed Away
2007|Shaun the Sheep
2008|A Matter of Loaf and Death
2011|Arthur Christmas
2012|The Pirates! In an Adventure with Scientists!
2012|The Pirates! Band of Misfits
2015|Shaun the Sheep Movie
2018|Early Man
2019|A Shaun the Sheep Movie: Farmageddon
2023|Chicken Run: Dawn of the Nugget
2024|Wallace & Gromit: Vengeance Most Fowl`},
{key:'laika',type:'studio',entries:`2009|Coraline
2012|ParaNorman
2014|The Boxtrolls
2016|Kubo and the Two Strings
2019|Missing Link`},
{key:'soyuz',type:'studio',entries:`1957|Снежная королева|The Snow Queen
1968|Малыш и Карлсон
1969|Ну, погоди!|Nu, pogodi!|Well, Just You Wait!
1969|Крокодил Гена|Gena the Crocodile
1969|Винни-Пух|Winnie-the-Pooh
1969|Бременские музыканты
1969|Умка
1970|Карлсон вернулся
1971|Чебурашка
1971|Винни-Пух идёт в гости
1972|Винни-Пух и день забот
1973|По следам бременских музыкантов
1974|Шапокляк
1975|Ёжик в тумане|Hedgehog in the Fog
1976|Котёнок по имени Гав
1977|Бобик в гостях у Барбоса
1978|Трое из Простоквашино
1979|Летучий корабль
1980|Каникулы в Простоквашино
1982|Жил-был пёс|Once Upon a Dog
1983|Чебурашка идёт в школу
1984|Зима в Простоквашино
1984|Возвращение блудного попугая
2018|Простоквашино
2021|Ну, погоди! Каникулы`},
{key:'melnitsa',type:'studio',entries:`2004|Алёша Попович и Тугарин Змей
2006|Добрыня Никитич и Змей Горыныч
2007|Илья Муромец и Соловей Разбойник
2010|Три богатыря и Шамаханская царица
2012|Три богатыря на дальних берегах
2015|Три богатыря. Ход конём
2016|Три богатыря и Морской царь
2017|Три богатыря и принцесса Египта
2018|Три богатыря и наследница престола
2006|Лунтик и его друзья|Лунтик
2011|Барбоскины
2013|Иван Царевич и Серый Волк 2
2011|Иван Царевич и Серый Волк
2016|Иван Царевич и Серый Волк 3
2019|Иван Царевич и Серый Волк 4
2022|Иван Царевич и Серый Волк 5
2020|Конь Юлий и большие скачки
2021|Три богатыря и Конь на троне`},
{key:'peterburg',type:'studio',entries:`2003|Смешарики|Kikoriki
2004|Смешарики|Kikoriki
2011|Смешарики. Начало|Kikoriki: Team Invincible
2012|Смешарики. Пин-код|Kikoriki: Pin-Code
2016|Смешарики. Легенда о золотом драконе
2018|Смешарики. Дежавю
2020|Смешарики. Новый сезон
2015|Малышарики`},
{key:'childhood',type:'classic',entries:`1987|Teenage Mutant Ninja Turtles
2003|Teenage Mutant Ninja Turtles
1992|Batman: The Animated Series
1993|Biker Mice from Mars
1994|Spider-Man
1994|The Mask: Animated Series
1995|The Mask: Animated Series
1995|The Twisted Tales of Felix the Cat
1993|Sonic the Hedgehog
1993|Adventures of Sonic the Hedgehog
1995|The Little Lulu Show
1991|The Adventures of Tintin
1997|The New Adventures of Captain Planet
1998|The Powerpuff Girls
1999|Sabrina: The Animated Series
2001|The Fairly OddParents
2002|Mr. Bean: The Animated Series
2004|The Backyardigans
2004|Winx Club
2004|Peppa Pig
2005|The Life and Times of Juniper Lee
2007|Shaun the Sheep
2008|The Garfield Show
2009|Masha and the Bear|Маша и Медведь
2010|The Fixies|Фиксики
2011|The Fixies|Фиксики
2010|My Little Pony: Friendship Is Magic
2010|The Octonauts
2010|Octonauts
2011|Robocar Poli
2012|LEGO Ninjago: Masters of Spinjitzu
2011|Ninjago: Masters of Spinjitzu
2013|PAW Patrol
2014|Miraculous: Tales of Ladybug & Cat Noir
2015|Miraculous: Tales of Ladybug & Cat Noir
2000|The Emperor's New Groove
2004|The SpongeBob SquarePants Movie
2001|Jimmy Neutron: Boy Genius
1998|The Rugrats Movie
2000|Rugrats in Paris: The Movie
2003|Rugrats Go Wild
2002|Hey Arnold! The Movie
2002|The Wild Thornberrys Movie
2003|Looney Tunes: Back in Action
1993|Once Upon a Forest
1997|Anastasia
1998|Quest for Camelot
1999|The Iron Giant
2000|The Tigger Movie
2002|Return to Never Land
2003|Piglet's Big Movie
2005|Pooh's Heffalump Movie
2002|The Powerpuff Girls Movie
2007|The Simpsons Movie
2006|The Ant Bully
2006|Monster House
2006|Barnyard
2011|Rango
2009|9
1986|An American Tail
1988|The Land Before Time
1989|All Dogs Go to Heaven
1995|Balto
1998|The Prince of Egypt
1990|The Nutcracker Prince
1994|The Swan Princess
1982|The Last Unicorn
1982|The Secret of NIMH
1989|The BFG
2004|The Polar Express
2009|A Christmas Carol
2004|The Incredibles
2001|Shrek
2002|Ice Age
1981|The Smurfs
1990|Moomin
1975|Кот Леопольд|Leopold the Cat
1988|Остров сокровищ|Treasure Island
1981|Пластилиновая ворона
1983|Падал прошлогодний снег
1986|Следствие ведут Колобки
1975|Приключения капитана Врунгеля
1976|38 попугаев
1980|Капитошка
1982|Пёс в сапогах
1967|Маугли
1965|Каникулы Бонифация
1966|Варежка`},
{key:'russtv',type:'channel',entries:`2004|Смешарики|Kikoriki
2006|Лунтик и его друзья|Moonzy
2009|Маша и Медведь|Masha and the Bear
2010|Фиксики|The Fixies
2011|Барбоскины|The Barkers
2012|Смешарики. ПИН-код|Kikoriki: Pin-Code`},
{key:'cg-animals',type:'genre',entries:`1940|Tom and Jerry
1941|Dumbo
1942|Bambi
1955|Lady and the Tramp
1961|One Hundred and One Dalmatians
1967|The Jungle Book
1970|The Aristocats
1981|The Fox and the Hound
1988|The Land Before Time
1989|All Dogs Go to Heaven
1994|The Lion King
1995|Balto
1995|Timon & Pumbaa
1998|CatDog
1999|Courage the Cowardly Dog
2001|Shrek
2002|Ice Age
2003|Finding Nemo
2005|Madagascar
2006|Over the Hedge
2007|Ratatouille
2007|Shaun the Sheep
2008|Bolt
2008|Kung Fu Panda
2010|The Octonauts
2010|Octonauts
2011|Rio
2011|Puss in Boots
2013|The Croods
2015|The Peanuts Movie
2016|Zootopia
2016|The Secret Life of Pets
2016|Finding Dory
2017|Ferdinand
2022|Puss in Boots: The Last Wish
2004|Смешарики
2006|Лунтик и его друзья
2011|Барбоскины
2009|Маша и медведь`},
{key:'cg-princess',type:'genre',entries:`1937|Snow White and the Seven Dwarfs
1950|Cinderella
1959|Sleeping Beauty
1989|The Little Mermaid
1991|Beauty and the Beast
1992|Aladdin
1995|Pocahontas
1997|Anastasia
1998|Mulan
2004|Winx Club
2009|The Princess and the Frog
2010|Tangled
2012|Brave
2013|Frozen
2015|Star vs. the Forces of Evil
2016|Moana
2017|Tangled: The Series
2017|Rapunzel's Tangled Adventure
2019|Frozen II
2021|Raya and the Last Dragon
2023|Wish
2024|Moana 2`},
{key:'cg-friendship',type:'genre',entries:`1995|Toy Story
1999|Toy Story 2
2010|Toy Story 3
2019|Toy Story 4
2001|Monsters, Inc.
2013|Monsters University
2002|Lilo & Stitch
2004|Foster's Home for Imaginary Friends
2009|Up
2010|Adventure Time
2011|The Amazing World of Gumball
2015|Inside Out
2024|Inside Out 2
2021|Luca
2022|Turning Red
2017|Coco
2004|Смешарики
2006|Лунтик и его друзья
1996|Hey Arnold!
1994|Life with Louie
2000|The Kids from Room 402
2012|Gravity Falls
2015|We Bare Bears`},
{key:'cg-preschool',type:'genre',entries:`2000|Clifford the Big Red Dog
1999|Dragon Tales
2004|Peppa Pig
2006|Mickey Mouse Clubhouse
2007|Shaun the Sheep
2009|Dinosaur Train
2010|Octonauts
2010|The Octonauts
2012|Daniel Tiger's Neighborhood
2013|PAW Patrol
2006|Лунтик и его друзья
2015|Малышарики
2009|Маша и Медведь
2011|Барбоскины`},
{key:'cg-tech',type:'genre',entries:`1999|The Iron Giant
2005|Robots
2008|WALL-E
2014|Big Hero 6
2021|The Mitchells vs. the Machines
2024|The Wild Robot
1996|Dexter's Laboratory
2005|Ben 10
2004|Megas XLR
2010|Generator Rex
2010|Фиксики|The Fixies
2012|Смешарики. ПИН-код|Kikoriki: Pin-Code`},
{key:'cg-superhero',type:'genre',entries:`1992|Batman: The Animated Series
1992|X-Men
1994|Spider-Man
1996|Superman: The Animated Series
1999|Batman Beyond
2000|X-Men: Evolution
2001|Justice League
2003|Teen Titans
2004|Justice League Unlimited
2004|The Batman
2005|Ben 10
2008|Ben 10: Alien Force
2010|Ben 10: Ultimate Alien
2012|Ben 10: Omniverse
2016|Ben 10
2010|Young Justice
2004|The Incredibles
2018|Incredibles 2
2018|Spider-Man: Into the Spider-Verse
2023|Spider-Man: Across the Spider-Verse
2014|Big Hero 6
2013|Teen Titans Go!
2017|The Lego Batman Movie
2022|DC League of Super-Pets
2020|Miraculous World: New York, United HeroeZ
2015|Miraculous: Tales of Ladybug & Cat Noir
2010|Avengers: Earth's Mightiest Heroes
2013|Avengers Assemble
2012|Ultimate Spider-Man
2017|Marvel's Spider-Man`},
{key:'cg-learning',type:'genre',entries:`1994|The Magic School Bus
2002|Cyberchase
2011|Wild Kratts
2009|Dinosaur Train
2012|Смешарики. Пин-код|Kikoriki: Pin-Code
2010|Фиксики|The Fixies
2010|Octonauts
2010|The Octonauts`}
]
const normalize=(v:unknown)=>String(v??'').normalize('NFKC').toLowerCase().replace(/ё/g,'е').replace(/[^\p{L}\p{N}]/gu,'')
const index=new Map<string,Set<string>>()
for(const group of groups)for(const line of group.entries.split('\n')){
  const [year,...titles]=line.split('|')
  for(const title of titles){
    const key=year+':'+normalize(title)
    const tags=index.get(key)??new Set<string>()
    tags.add(group.type+':'+group.key);index.set(key,tags)
  }
}
// Known IDs are used only with an exact media type; no TV/movie numeric collisions.
const imdbTags:Record<string,string[]> = {
  tt0417299:['channel:nick'], tt1695360:['channel:nick'], tt0760437:['channel:cn','genre:cg-superhero'],
  tt1192169:['channel:cn','genre:cg-superhero'], tt1622696:['channel:cn','genre:cg-superhero'], tt2293002:['channel:cn','genre:cg-superhero'], tt6148376:['channel:cn','genre:cg-superhero'],
  tt1146431:['channel:cn','genre:cg-superhero'], tt2290147:['channel:cn','genre:cg-superhero'], tt13186528:['channel:cn','genre:cg-superhero'],
  tt0114709:['studio:pixar'], tt0120623:['studio:pixar'], tt0266543:['studio:pixar'], tt0198781:['studio:pixar'], tt0317705:['studio:pixar','genre:cg-superhero'],
  tt0126029:['studio:dreamworks'], tt0268380:['studio:bluesky'], 
  tt0206512:['channel:nick'], tt1865718:['channel:disneytv'], tt0853174:['studio:peterburg','channel:russtv','genre:cg-animals','genre:cg-friendship'], tt0984586:['studio:melnitsa','channel:russtv','genre:cg-preschool','genre:cg-learning'], tt3968624:['studio:melnitsa','channel:russtv','genre:cg-preschool'], tt0112047:['channel:jetix','genre:cg-friendship'], tt0242210:['channel:jetix','genre:cg-friendship']
}
const tvmazeTags:Record<number,string[]>={69972:['studio:peterburg','channel:russtv','genre:cg-animals','genre:cg-friendship'],38199:['channel:russtv','genre:cg-learning','genre:cg-tech'],27963:['studio:melnitsa','channel:russtv','genre:cg-preschool','genre:cg-learning'],30534:['studio:melnitsa','channel:russtv','genre:cg-preschool'],8915:['channel:jetix','genre:cg-friendship'],7442:['channel:jetix','genre:cg-friendship'],24884:['studio:peterburg','channel:russtv','genre:cg-learning','genre:cg-tech'],10998:['studio:peterburg','genre:cg-preschool','genre:cg-learning']}
const networkAliases:Record<string,string>={стс:'russtv',карусель:'russtv',мульт:'russtv',cartoonnetwork:'cn',nickelodeon:'nick',nicktoons:'nick',disneychannel:'disneytv',disneyxd:'disneytv',toondisney:'disneytv',jetix:'jetix',foxkids:'jetix',boomerang:'boomerang',pbskids:'pbs',kidswb:'kidswb'}
const studioAliases:Record<string,string>={pixar:'pixar',pixaranimationstudios:'pixar',waltdisneyanimationstudios:'disney',dreamworksanimation:'dreamworks',blueskystudios:'bluesky',illumination:'illumination',illuminationentertainment:'illumination',sonypicturesanimation:'sony',warnerbrosanimation:'warner',hannabarbera:'hanna',aardmananimations:'aardman',laika:'laika',soyuzmultfilm:'soyuz',союзмультфильм:'soyuz',мельница:'melnitsa'}
export function cartoonTags(film:CatalogSummary){
  const tags=new Set<string>()
  if(film.kind!=='cartoon')return tags
  const year=Number(film.release_year)
  for(const title of [film.original_title,film.title])for(const tag of index.get(year+':'+normalize(title))??[])tags.add(tag)
  for(const tag of imdbTags[String(film.imdb_id)]??[])tags.add(tag)
  for(const key of String(film.cartoon_channels||'').split('|'))if(Object.hasOwn(cartoonChannelLabels,key))tags.add('channel:'+key)
  for(const tag of tvmazeTags[Number(film.tvmaze_id)]??[])tags.add(tag)
  for(const value of String(film.networks||film.network||'').split('|')){const key=networkAliases[normalize(value)];if(key)tags.add('channel:'+key)}
  for(const value of String(film.production_companies||'').split('|')){const key=studioAliases[normalize(value)];if(key)tags.add('studio:'+key)}
  const genres=String(film.genres||'').split(/,\s*/)
  for(const [key,raw] of Object.entries(rawGenres))if(raw.some(g=>genres.includes(g)))tags.add('genre:'+key)
  if(year>0&&year<=2015&&![...genres].some(g=>g==='Adult')&&[...tags].some(t=>t.startsWith('channel:')||t.startsWith('studio:')))tags.add('classic:childhood')
  if(tags.has('classic:childhood'))tags.add('genre:cg-childhood')
  return tags
}

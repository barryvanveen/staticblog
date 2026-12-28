const sortControl = document.getElementById('nicolas-cage-sort')
const movieGroups = document.getElementById('nicolas-cage-movie-groups')

sortControl.addEventListener('change', () => {
  const [field, direction] = sortControl.value.split('-')
  const movies = Array.from(movieGroups.querySelectorAll('li[data-year]'))

  movies.sort((first, second) => {
    const difference =
      Number(first.dataset[field]) - Number(second.dataset[field])
    const order = direction === 'asc' ? difference : -difference

    return order || Number(first.dataset.order) - Number(second.dataset.order)
  })

  movieGroups.replaceChildren()

  let currentGroup
  let currentGroupKey

  movies.forEach(movie => {
    const year = Number(movie.dataset.year)
    const rating = Number(movie.dataset.rating)
    const groupIndex = Math.min(Math.floor(rating), 9)
    const groupKey = field === 'year' ? `year-${year}` : `rating-${groupIndex}`
    movie.querySelector('[data-movie-year]').classList.toggle('hidden', field === 'year')

    if (groupKey !== currentGroupKey) {
      const heading = document.createElement('h2')
      const section = document.createElement('section')
      const list = document.createElement('ul')

      heading.className = 'mt-8'
      heading.id = `nicolas-cage-${groupKey}`
      heading.textContent =
        field === 'year' ? String(year) : `${groupIndex}+`
      section.setAttribute('aria-labelledby', heading.id)
      list.className = 'my-4 flex list-none flex-col gap-2 p-0'
      section.append(heading, list)
      movieGroups.append(section)

      currentGroup = list
      currentGroupKey = groupKey
    }

    currentGroup.append(movie)
  })
})

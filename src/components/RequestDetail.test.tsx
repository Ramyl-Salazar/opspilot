import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { expect, it, vi } from 'vitest'

import { offlineRequests } from '../data'
import { RequestDetail } from './RequestDetail'

it('keeps the selected correction available after a save fails and closes it after success', async () => {
  const request = offlineRequests()[0]
  const onCorrect = vi.fn()
  const props = {
    request,
    events: [],
    categories: ['Finance', 'Events'],
    saving: false,
    readOnly: false,
    notice: '',
    error: '',
    onStatus: vi.fn(),
    onCorrect,
  }
  const { rerender } = render(<RequestDetail {...props} />)

  fireEvent.click(screen.getByRole('button', { name: 'Correct route' }))
  fireEvent.change(screen.getByLabelText('Correct category'), { target: { value: 'Events' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save correction' }))
  expect(onCorrect).toHaveBeenCalledWith('Events')

  rerender(<RequestDetail {...props} error="The correction could not be saved." />)
  expect(screen.getByRole('alert')).toHaveTextContent('could not be saved')
  expect(screen.getByLabelText('Correct category')).toHaveValue('Events')
  expect(screen.getByRole('button', { name: 'Save correction' })).toBeEnabled()

  rerender(<RequestDetail {...props} request={{ ...request, category: 'Events' }} error="" />)
  await waitFor(() => expect(screen.queryByLabelText('Correct category')).not.toBeInTheDocument())
})

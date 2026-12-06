import { useRef, useState } from 'react'

// Ruch krótszy niż próg to zwykłe dotknięcie, a nie przeciąganie
const DRAG_START_PX = 8

// Przeciąganie panelu w pionie palcem albo myszą (zdarzenia pointer obsługują oba).
// dragY to przesunięcie w trakcie ruchu (null bez ruchu); onRelease dostaje przesunięcie końcowe.
export function useSheetDrag(onRelease) {
  const dragRef = useRef(null)
  const [dragY, setDragY] = useState(null)

  function handlePointerDown(event) {
    dragRef.current = { startY: event.clientY, moving: false }
  }

  function handlePointerMove(event) {
    const drag = dragRef.current
    if (!drag) {
      return
    }
    // Mysz puszczona poza elementem przed rozpoczęciem ruchu nie wysłała pointerup
    if (event.buttons === 0) {
      dragRef.current = null
      return
    }
    const dy = event.clientY - drag.startY
    if (!drag.moving) {
      if (Math.abs(dy) < DRAG_START_PX) {
        return
      }
      drag.moving = true
      // Przechwycenie dopiero po ruchu, żeby zwykłe kliknięcie przycisku w uchwycie dalej działało
      event.currentTarget.setPointerCapture(event.pointerId)
    }
    setDragY(dy)
  }

  function finishDrag(event, cancelled) {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag?.moving) {
      return
    }
    setDragY(null)
    if (!cancelled) {
      onRelease(event.clientY - drag.startY)
    }
  }

  return {
    dragY,
    dragHandlers: {
      onPointerDown: handlePointerDown,
      onPointerMove: handlePointerMove,
      onPointerUp: (event) => finishDrag(event, false),
      // Przeglądarka przerywa gest np. przy obrocie ekranu; panel wraca wtedy na miejsce
      onPointerCancel: (event) => finishDrag(event, true),
    },
  }
}

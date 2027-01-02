import { useParams } from 'react-router-dom'
import GroupRoom from './groupDetail/GroupRoom.jsx'

// La sala de un grupo por su dirección: desde Hoy, la lista de grupos o una invitación.
export default function GroupDetail() {
  const { id } = useParams()
  return <GroupRoom key={id} id={id} />
}

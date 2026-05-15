type UserCardProps = {
  name: string;
};

const UserCard = ({ name }: UserCardProps) => {
  return <div className="card">User: {name}</div>;
};

export default UserCard;

type ButtonProps = {
  label: string;
  onClick?: () => void;
};

const Button = ({ label, onClick }: ButtonProps) => {
  return (
    <button className="btn" onClick={onClick} type="button">
      {label}
    </button>
  );
};

export default Button;
